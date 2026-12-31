// The sync engine: downloads changes made on other devices, uploads the changes
// waiting in the outbox, and handles a device's very first sync. It talks to
// the online database only through the small `RemoteStore` interface, so tests
// can use a fake one.

import { fromRemote, toRemote, type RemoteRow } from './remote.ts'
import {
  applyRemoteChanges,
  clearPendingChanges,
  getLocalRows,
  getPendingChanges,
  getSyncCursor,
  getSyncedTables,
  getSyncUser,
  hasLocalData,
  queueUpserts,
  reconcileStarters,
  setSyncCursor,
  setSyncedTables,
  setSyncUser,
  SYNC_TABLES,
  wipeLocalData,
  type PendingChange,
  type SyncTable,
} from './storage.ts'
import type { ExerciseType } from './types.ts'

export interface RemoteStore {
  getUserId(): Promise<string | null>
  // Rows (including deleted ones) changed at or after `since`, or all rows if null.
  pull(table: SyncTable, since: string | null): Promise<RemoteRow[]>
  upsert(table: SyncTable, rows: RemoteRow[]): Promise<void>
}

export type SyncState = 'idle' | 'syncing' | 'offline' | 'error' | 'choose'

export interface SyncStatus {
  state: SyncState
  pending: number // changes waiting to be uploaded
  message: string | null
  lastSyncedAt: number | null
}

export type InitialChoice = 'merge' | 'cloud'

const EPOCH = '1970-01-01T00:00:00+00:00'
const BATCH = 200

export function createSyncEngine(
  remote: RemoteStore,
  hooks: { onStatus: () => void; onDataChanged: () => void },
) {
  let state: SyncState = 'idle'
  let message: string | null = null
  let lastSyncedAt: number | null = null
  let running = false
  let again = false
  let choice: InitialChoice | null = null

  function setState(next: SyncState, text: string | null = null): void {
    state = next
    message = text
    hooks.onStatus()
  }

  function getStatus(): SyncStatus {
    return { state, pending: getPendingChanges().length, message, lastSyncedAt }
  }

  async function runOnce(): Promise<void> {
    setState('syncing')
    const userId = await remote.getUserId()
    if (!userId) {
      setState('idle')
      return
    }

    let dataChanged = false
    // A different household's data must never mix with this one's.
    const knownUser = getSyncUser()
    if (knownUser && knownUser !== userId) {
      wipeLocalData()
      dataChanged = true
    }
    setSyncUser(userId)

    const cursor = getSyncCursor()
    const initial = cursor === null

    const pulled = {} as Record<SyncTable, RemoteRow[]>
    const known = getSyncedTables()
    for (const table of SYNC_TABLES) pulled[table] = await remote.pull(table, initial || !known.includes(table) ? null : cursor)

    if (initial) {
      const remoteHasData = SYNC_TABLES.some((t) => pulled[t].some((r) => !r.deleted_at && !isStarter(t, r)))
      if (choice === null && hasLocalData() && remoteHasData) {
        // Both sides have their own data: ask the person what to do.
        setState('choose')
        return
      }
      if (choice === 'cloud') {
        wipeLocalData()
        dataChanged = true
      }
      choice = null
      reconcileStarters(
        pulled.exercises.map((r) => ({
          id: String(r.id),
          name: String(r.name),
          type: r.type as ExerciseType,
          isCustom: r.is_custom === true,
          deleted: !!r.deleted_at,
        })),
      )
    }

    let newest = cursor ?? EPOCH
    for (const table of SYNC_TABLES) {
      const upserts: { id: string }[] = []
      const deletedIds: string[] = []
      for (const row of pulled[table]) {
        if (typeof row.updated_at === 'string' && row.updated_at > newest) newest = row.updated_at
        if (row.deleted_at) {
          deletedIds.push(String(row.id))
          continue
        }
        const local = fromRemote(table, row)
        if (local) upserts.push(local)
      }
      if (applyRemoteChanges(table, upserts, deletedIds)) dataChanged = true
    }

    if (initial) {
      // Upload what only this device has (rows the household has never seen).
      for (const table of SYNC_TABLES) {
        const known = new Set(pulled[table].map((r) => String(r.id)))
        queueUpserts(
          table,
          getLocalRows(table)
            .map((r) => r.id)
            .filter((id) => !known.has(id)),
        )
      }
    }
    setSyncCursor(newest)
    setSyncedTables(SYNC_TABLES)

    await push()
    lastSyncedAt = Date.now()
    setState('idle')
    if (dataChanged) hooks.onDataChanged()
  }

  async function push(): Promise<void> {
    const pending = getPendingChanges()
    for (const table of SYNC_TABLES) {
      const rows = new Map(getLocalRows(table).map((r) => [r.id, r]))
      const upserts = pending.filter((c) => c.table === table && c.op === 'upsert')
      for (let i = 0; i < upserts.length; i += BATCH) {
        const batch = upserts.slice(i, i + BATCH)
        const payload = batch.filter((c) => rows.has(c.id)).map((c) => toRemote(table, rows.get(c.id)))
        if (payload.length > 0) await remote.upsert(table, payload)
        clearPendingChanges(batch)
      }
      const deletes = pending.filter((c) => c.table === table && c.op === 'delete')
      for (let i = 0; i < deletes.length; i += BATCH) {
        const batch: PendingChange[] = deletes.slice(i, i + BATCH)
        // A deleted marker is the full row plus a deleted time (not an erase), so
        // other devices learn of the delete even if the server never saw the row.
        const when = new Date().toISOString()
        const payload = batch.filter((c) => c.row).map((c) => ({ ...toRemote(table, c.row), deleted_at: when }))
        if (payload.length > 0) await remote.upsert(table, payload)
        clearPendingChanges(batch)
      }
    }
  }

  // Run a sync. If one is already running, run another straight after it.
  async function syncNow(): Promise<void> {
    if (running) {
      again = true
      return
    }
    running = true
    try {
      do {
        again = false
        try {
          await runOnce()
        } catch (error) {
          const text = error instanceof Error ? error.message : String(error)
          const offline = (typeof navigator !== 'undefined' && navigator.onLine === false) || /fetch|network|load failed/i.test(text)
          setState(offline ? 'offline' : 'error', offline ? null : text)
          again = false
        }
        if (state === 'choose') again = false
      } while (again)
    } finally {
      running = false
    }
  }

  // The person's answer to "this device and the cloud both have data".
  async function chooseInitial(answer: InitialChoice): Promise<void> {
    choice = answer
    await syncNow()
  }

  return { syncNow, chooseInitial, getStatus }
}

// Built-in starter exercises exist on every device, so they don't count as
// "the household has data".
function isStarter(table: SyncTable, row: RemoteRow): boolean {
  return table === 'exercises' && row.is_custom === false
}
