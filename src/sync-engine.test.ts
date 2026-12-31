import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fromRemote, toRemote, type RemoteRow } from './remote.ts'
import {
  addEntry,
  addExercise,
  addProfile,
  addTestResult,
  deleteExercise,
  deleteProfile,
  deleteTestResult,
  getEntries,
  getExercises,
  getPendingChanges,
  getProfiles,
  getTestResults,
  replaceAllData,
  getAllData,
  renameExercise,
  updateEntry,
  type SyncTable,
} from './storage.ts'
import { createSyncEngine, type RemoteStore } from './sync-engine.ts'
import type { CardioEntry, Entry } from './types.ts'

let data: Map<string, string>
beforeEach(() => {
  data = new Map()
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    removeItem: (k: string) => void data.delete(k),
  })
})

// A pretend online database held in memory. `tick` stands in for the server clock.
class FakeRemote implements RemoteStore {
  tables: Record<SyncTable, Map<string, RemoteRow>> = {
    profiles: new Map(),
    exercises: new Map(),
    entries: new Map(),
    templates: new Map(),
    test_results: new Map(),
  }
  user: string | null = 'household-1'
  failNext = false
  clock = 0
  private stamp(): string {
    return `2026-12-21T12:00:${String(++this.clock).padStart(2, '0')}.000000+00:00`
  }
  private check(): void {
    if (this.failNext) {
      this.failNext = false
      throw new Error('Failed to fetch')
    }
  }
  async getUserId() {
    return this.user
  }
  async pull(table: SyncTable, since: string | null) {
    this.check()
    return [...this.tables[table].values()].filter((r) => !since || (r.updated_at as string) >= since)
  }
  async upsert(table: SyncTable, rows: RemoteRow[]) {
    this.check()
    for (const row of rows) this.tables[table].set(String(row.id), { ...row, updated_at: this.stamp() })
  }
  live(table: SyncTable): RemoteRow[] {
    return [...this.tables[table].values()].filter((r) => !r.deleted_at)
  }
}

function engineFor(remote: FakeRemote) {
  const changed = vi.fn()
  return { engine: createSyncEngine(remote, { onStatus: () => {}, onDataChanged: changed }), changed }
}

// Switch the "device": each device has its own localStorage.
function useDevice(store: Map<string, string>): void {
  data = store
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
  })
}

const cardio = (profileId: string, exerciseId: string, date = '2026-12-20'): Omit<CardioEntry, 'id'> => ({
  type: 'cardio', profileId, exerciseId, date, distanceKm: 5, durationMin: 30, difficulty: 5,
})

describe('outbox', () => {
  it('queues adds, edits and deletes, with cascades', () => {
    const p = addProfile('Sam', '#4f8cff')
    const ex = getExercises()[0]
    const e = addEntry(cardio(p.id, ex.id))
    expect(getPendingChanges().map((c) => `${c.table}:${c.op}`).sort()).toEqual(['entries:upsert', 'profiles:upsert'])
    deleteProfile(p.id)
    const ops = Object.fromEntries(getPendingChanges().map((c) => [`${c.table}:${c.id}`, c.op]))
    expect(ops[`profiles:${p.id}`]).toBe('delete')
    expect(ops[`entries:${e.id}`]).toBe('delete')
  })

  it('does not queue the starter exercises seeded on a device', () => {
    getExercises()
    expect(getPendingChanges()).toEqual([])
  })

  it('queues only the rows that changed', () => {
    const p = addProfile('Sam', '#4f8cff')
    const e = addEntry(cardio(p.id, getExercises()[0].id))
    const first = getPendingChanges().find((c) => c.id === e.id)!
    updateEntry({ ...e, notes: 'hi' } as Entry)
    const second = getPendingChanges().find((c) => c.id === e.id)!
    expect(second.n).toBe(first.n + 1)
  })

  it('a failed restore also rolls back the outbox', () => {
    addProfile('Sam', '#4f8cff')
    const before = JSON.stringify(getPendingChanges())
    const backup = { ...getAllData(), profiles: [] }
    const real = localStorage.setItem
    let calls = 0
    localStorage.setItem = (k: string, v: string) => {
      if (++calls === 3) throw new Error('full')
      real(k, v)
    }
    expect(() => replaceAllData(backup)).toThrow()
    localStorage.setItem = real
    expect(JSON.stringify(getPendingChanges())).toBe(before)
  })
})

describe('row conversion', () => {
  it('round-trips every kind of entry', () => {
    const base = { id: 'a', profileId: 'p', exerciseId: 'x', date: '2026-12-20', notes: 'n' }
    const entries: Entry[] = [
      { ...base, type: 'cardio', distanceKm: 5, durationMin: 30, difficulty: 4 },
      { ...base, type: 'weights', weightKg: 60, reps: 8, sets: 3 },
      { ...base, type: 'bodyweight', reps: 10, sets: 3 },
    ]
    for (const e of entries) expect(fromRemote('entries', toRemote('entries', e) as RemoteRow)).toEqual(e)
  })

  it('skips damaged rows instead of trusting them', () => {
    expect(fromRemote('entries', { id: 'a', type: 'weights', profile_id: 'p', exercise_id: 'x', date: 'nope' })).toBeNull()
    expect(fromRemote('profiles', { id: 'a', name: '', colour: '#000000' })).toBeNull()
  })
})

describe('sync engine', () => {
  it('uploads a device\'s data the first time, then downloads it on another device', async () => {
    const remote = new FakeRemote()
    const deviceA = new Map<string, string>()
    const deviceB = new Map<string, string>()

    useDevice(deviceA)
    const p = addProfile('Sam', '#4f8cff')
    const run = getExercises().find((e) => e.name === 'Running')!
    addEntry(cardio(p.id, run.id))
    await engineFor(remote).engine.syncNow()
    expect(remote.live('profiles')).toHaveLength(1)
    expect(remote.live('entries')).toHaveLength(1)
    expect(getPendingChanges()).toEqual([])

    useDevice(deviceB)
    getExercises() // device B has its own starters, with different ids
    const { engine, changed } = engineFor(remote)
    await engine.syncNow()
    expect(getProfiles().map((x) => x.name)).toEqual(['Sam'])
    expect(getEntries(p.id)).toHaveLength(1)
    expect(changed).toHaveBeenCalled()
    // starters were swapped for the household's, not duplicated
    expect(getExercises().filter((e) => e.name === 'Running')).toHaveLength(1)
    expect(getExercises().find((e) => e.name === 'Running')!.id).toBe(run.id)
    expect(getPendingChanges()).toEqual([])
  })

  it('syncs edits and deletes between devices', async () => {
    const remote = new FakeRemote()
    const A = new Map<string, string>()
    const B = new Map<string, string>()
    useDevice(A)
    const p = addProfile('Sam', '#4f8cff')
    const mine = addExercise('Plank', 'bodyweight')
    await engineFor(remote).engine.syncNow()
    useDevice(B)
    await engineFor(remote).engine.syncNow()

    useDevice(B)
    renameExercise(mine.id, 'Long plank')
    deleteProfile(p.id)
    await engineFor(remote).engine.syncNow()

    useDevice(A)
    await engineFor(remote).engine.syncNow()
    expect(getExercises().find((e) => e.id === mine.id)?.name).toBe('Long plank')
    expect(getProfiles()).toEqual([])
  })

  it('keeps changes made offline and uploads them later', async () => {
    const remote = new FakeRemote()
    const p = addProfile('Sam', '#4f8cff')
    const { engine } = engineFor(remote)
    remote.failNext = true
    await engine.syncNow()
    expect(engine.getStatus().state).toBe('offline')
    expect(getPendingChanges().length).toBeGreaterThan(0)
    await engine.syncNow()
    expect(engine.getStatus().state).toBe('idle')
    expect(getPendingChanges()).toEqual([])
    expect(remote.live('profiles').map((r) => r.id)).toEqual([p.id])
  })

  it('does nothing when nobody is signed in', async () => {
    const remote = new FakeRemote()
    remote.user = null
    addProfile('Sam', '#4f8cff')
    await engineFor(remote).engine.syncNow()
    expect(remote.live('profiles')).toHaveLength(0)
    expect(getPendingChanges().length).toBeGreaterThan(0)
  })

  it('asks before mixing a device\'s own data with the household\'s', async () => {
    const remote = new FakeRemote()
    const A = new Map<string, string>()
    const B = new Map<string, string>()
    useDevice(A)
    addProfile('Sam', '#4f8cff')
    await engineFor(remote).engine.syncNow()

    useDevice(B)
    addProfile('Alex', '#ff6b6b')
    const { engine } = engineFor(remote)
    await engine.syncNow()
    expect(engine.getStatus().state).toBe('choose')
    expect(getProfiles().map((x) => x.name)).toEqual(['Alex']) // untouched until they answer

    await engine.chooseInitial('merge')
    expect(getProfiles().map((x) => x.name).sort()).toEqual(['Alex', 'Sam'])
    expect(remote.live('profiles')).toHaveLength(2)
  })

  it('"use online copy" replaces this device\'s data', async () => {
    const remote = new FakeRemote()
    const A = new Map<string, string>()
    const B = new Map<string, string>()
    useDevice(A)
    addProfile('Sam', '#4f8cff')
    await engineFor(remote).engine.syncNow()

    useDevice(B)
    addProfile('Alex', '#ff6b6b')
    const { engine } = engineFor(remote)
    await engine.syncNow()
    await engine.chooseInitial('cloud')
    expect(getProfiles().map((x) => x.name)).toEqual(['Sam'])
    expect(remote.live('profiles')).toHaveLength(1)
  })

  it('a starter deleted on one device does not come back on a new one', async () => {
    const remote = new FakeRemote()
    const A = new Map<string, string>()
    const B = new Map<string, string>()
    useDevice(A)
    const rowing = getExercises().find((e) => e.name === 'Rowing')!
    addProfile('Sam', '#4f8cff') // so the device has something to upload
    deleteExercise(rowing.id)
    await engineFor(remote).engine.syncNow()

    useDevice(B)
    getExercises()
    await engineFor(remote).engine.syncNow()
    expect(getExercises().some((e) => e.name === 'Rowing')).toBe(false)
  })

  it('switching to a different household clears the old household\'s data first', async () => {
    const remote = new FakeRemote()
    addProfile('Sam', '#4f8cff')
    await engineFor(remote).engine.syncNow()
    const other = new FakeRemote() // a different household has its own, empty, database
    other.user = 'household-2'
    await engineFor(other).engine.syncNow()
    expect(getProfiles()).toEqual([])
  })
})

describe('physical test results', () => {
  it('sync to another device, and so does deleting one', async () => {
    const remote = new FakeRemote()
    const phone = data
    const sam = addProfile('Sam', '#4f8cff')
    const run = addTestResult(sam.id, 'run-1.5mile', '2026-12-31', 645)
    const grip = addTestResult(sam.id, 'grip', '2026-12-31', 48.5)
    await engineFor(remote).engine.syncNow()

    const laptop = new Map<string, string>()
    useDevice(laptop)
    await engineFor(remote).engine.syncNow()
    expect(getTestResults(sam.id)).toEqual(expect.arrayContaining([run, grip]))
    deleteTestResult(run.id)
    await engineFor(remote).engine.syncNow()

    useDevice(phone)
    await engineFor(remote).engine.syncNow()
    expect(getTestResults(sam.id)).toEqual([grip])
  })

  it('a device updated late still gets results saved before its last sync', async () => {
    const remote = new FakeRemote()
    const sam = addProfile('Sam', '#4f8cff')
    await engineFor(remote).engine.syncNow()
    // Another device saves a result, and then this one syncs with the old version
    // of the app, which moves its place in the queue past that result.
    await remote.upsert('test_results', [toRemote('test_results', { id: 'r1', profileId: sam.id, test: 'grip', date: '2026-12-31', value: 50 })])
    data.delete('gym.syncedTables') // the old version didn't keep this
    data.set('gym.syncCursor', '2026-12-21T12:00:59.000000+00:00')
    await engineFor(remote).engine.syncNow()
    expect(getTestResults(sam.id).map((r) => r.id)).toEqual(['r1'])
  })
})
