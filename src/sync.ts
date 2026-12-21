// Wires the sync engine to the real database and decides WHEN to sync:
// at start-up, after sign-in, soon after any change, when the connection comes
// back, when the app is brought to the front, and every minute as a safety net.

import { supabaseRemote } from './remote-supabase.ts'
import { createSyncEngine, type InitialChoice, type SyncStatus } from './sync-engine.ts'
import { onLocalChange } from './storage.ts'
import { syncConfigured } from './supabase.ts'

const listeners = new Set<() => void>()
let dataChangedHandler: () => void = () => {}

const engine = createSyncEngine(supabaseRemote, {
  onStatus: () => listeners.forEach((l) => l()),
  onDataChanged: () => dataChangedHandler(),
})

export function getSyncStatus(): SyncStatus {
  return engine.getStatus()
}

// Call the listener whenever the status changes. Returns a function to stop.
export function onSyncStatus(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function syncNow(): Promise<void> {
  return syncConfigured ? engine.syncNow() : Promise.resolve()
}

export function chooseInitial(choice: InitialChoice): Promise<void> {
  return engine.chooseInitial(choice)
}

let started = false

// Start watching for reasons to sync. `onDataChanged` runs when changes from
// another device arrived and the screen should be redrawn.
export function startSync(onDataChanged: () => void): void {
  if (!syncConfigured || started) return
  started = true
  dataChangedHandler = onDataChanged

  let timer: ReturnType<typeof setTimeout> | undefined
  onLocalChange(() => {
    clearTimeout(timer)
    timer = setTimeout(() => void syncNow(), 1500) // wait for a burst of changes to finish
  })
  window.addEventListener('online', () => void syncNow())
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') void syncNow()
  })
  setInterval(() => {
    if (document.visibilityState === 'visible') void syncNow()
  }, 60_000)
  void syncNow()
}
