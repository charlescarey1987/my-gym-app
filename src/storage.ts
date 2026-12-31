// The ONLY file that reads or writes saved data.
// Right now it saves to the browser's localStorage. Later we can swap the
// inside of these functions for an online database without touching any screens.

import { isValidPhoto } from './photo.ts'
import type { BackupData, Entry, Exercise, ExerciseType, FitnessTestId, Profile, Template, TestResult } from './types.ts'
import type { Units } from './units.ts'

const KEYS = {
  profiles: 'gym.profiles',
  exercises: 'gym.exercises',
  entries: 'gym.entries',
  activeProfile: 'gym.activeProfileId',
  lastProfile: 'gym.lastProfileId',
  restSeconds: 'gym.restSeconds',
  templates: 'gym.templates',
  testResults: 'gym.testResults',
  drafts: 'gym.workoutDrafts',
  seededStarters: 'gym.seededStarters',
  // Online sync bookkeeping (see the "Online sync" section below).
  outbox: 'gym.outbox',
  syncCursor: 'gym.syncCursor',
  syncedTables: 'gym.syncedTables',
  syncUser: 'gym.syncUser',
  access: 'gym.access',
} as const

// --- Small helpers (private to this file) ---

// Read a list from localStorage. If nothing is saved, or the saved text is
// damaged, return an empty list instead of crashing the app.
function load<T>(key: string): T[] {
  const raw = localStorage.getItem(key)
  if (!raw) return []
  try {
    const parsed: unknown = JSON.parse(raw)
    return Array.isArray(parsed) ? (parsed as T[]) : []
  } catch {
    return []
  }
}

// The lists that are copied to the online database, by their storage key.
export type SyncTable = 'profiles' | 'exercises' | 'entries' | 'templates' | 'test_results'
export const SYNC_TABLES: SyncTable[] = ['profiles', 'exercises', 'entries', 'templates', 'test_results']
const TABLE_OF_KEY: Record<string, SyncTable> = {
  [KEYS.profiles]: 'profiles',
  [KEYS.exercises]: 'exercises',
  [KEYS.entries]: 'entries',
  [KEYS.templates]: 'templates',
  [KEYS.testResults]: 'test_results',
}
const KEY_OF_TABLE: Record<SyncTable, string> = {
  profiles: KEYS.profiles,
  exercises: KEYS.exercises,
  entries: KEYS.entries,
  templates: KEYS.templates,
  test_results: KEYS.testResults,
}

// Saves a list WITHOUT noting it for upload. Used for changes that came FROM
// the online database (so they aren't sent straight back).
function saveQuiet<T>(key: string, items: T[]): void {
  localStorage.setItem(key, JSON.stringify(items))
}

// Saves a list. For the synced lists, every row that was added, changed or
// removed compared with what was saved before is noted in the outbox, so every
// function below (add, edit, delete, cascades, restore) is synced automatically.
function save<T>(key: string, items: T[]): void {
  const table = TABLE_OF_KEY[key]
  if (!table) {
    saveQuiet(key, items)
    return
  }
  const before = load<{ id: string }>(key)
  saveQuiet(key, items)
  const changes = diffRows(before, items as unknown as { id: string }[])
  if (changes.length > 0) {
    noteChanges(table, changes)
    announceLocalChange()
  }
}

function newId(): string {
  return crypto.randomUUID()
}

// --- Starter exercises (added the first time the app runs) ---

const STARTER_EXERCISES: { name: string; type: ExerciseType }[] = [
  { name: 'Running', type: 'cardio' },
  { name: 'Cycling', type: 'cardio' },
  { name: 'Rowing', type: 'cardio' },
  { name: 'Bench Press', type: 'weights' },
  { name: 'Squat', type: 'weights' },
  { name: 'Deadlift', type: 'weights' },
  { name: 'Push-ups', type: 'bodyweight' },
  { name: 'Pull-ups', type: 'bodyweight' },
  { name: 'Sit-ups', type: 'bodyweight' },
]

function starterKey(starter: { name: string; type: ExerciseType }): string {
  return `${starter.type}:${starter.name}`
}

// --- Settings (kept on this device only, not part of backups) ---

const DEFAULT_REST_SECONDS = 90

// How long the rest timer lasts when you press Start.
export function getRestSeconds(): number {
  const saved = Number(localStorage.getItem(KEYS.restSeconds))
  return Number.isInteger(saved) && saved >= 5 && saved <= 3600 ? saved : DEFAULT_REST_SECONDS
}

export function setRestSeconds(seconds: number): void {
  if (Number.isInteger(seconds) && seconds >= 5 && seconds <= 3600) {
    localStorage.setItem(KEYS.restSeconds, String(seconds))
  }
}

// --- Unsaved template workouts (kept on this device only) ---

// What was typed into a template's workout page but not saved yet. The boxes are
// kept as text, exactly as typed, with the units they were typed in.
export interface WorkoutDraft {
  date: string
  units: Units
  repsBoxes?: true // body weight boxes are the reps of each set; older drafts have [reps, sets]
  setBoxes?: true // weights boxes are a weight and reps for each set; older drafts have [weight, reps, sets]
  exercises: Record<string, { values: string[]; notes: string; skipped: boolean; done?: boolean }> // by exercise id
}

function loadDrafts(): Record<string, WorkoutDraft> {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(KEYS.drafts) ?? '{}')
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, WorkoutDraft>) : {}
  } catch {
    return {}
  }
}

export function getDraft(profileId: string, templateId: string): WorkoutDraft | null {
  return loadDrafts()[`${profileId}:${templateId}`] ?? null
}

// Pass null to forget the draft (the workout was saved, or started again).
export function setDraft(profileId: string, templateId: string, draft: WorkoutDraft | null): void {
  const drafts = loadDrafts()
  delete drafts[`${profileId}:${templateId}`]
  if (draft) drafts[`${profileId}:${templateId}`] = draft // added at the end: the latest is always last
  try {
    localStorage.setItem(KEYS.drafts, JSON.stringify(drafts))
  } catch {
    // Out of space: typing must still work, it just won't be remembered.
  }
}

// The template this profile was filling in most recently and hasn't saved, if any.
export function getUnfinishedTemplate(profileId: string): Template | null {
  const templates = getTemplates(profileId)
  for (const key of Object.keys(loadDrafts()).reverse()) {
    const template = templates.find((t) => key === `${profileId}:${t.id}`)
    if (template) return template
  }
  return null
}

// Forget every draft (used when signing out).
export function clearDrafts(): void {
  localStorage.removeItem(KEYS.drafts)
}

// --- What the signed-in account may do (see access.ts) ---

export function getSavedAccess(): { userId: string; access: string } | null {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(KEYS.access) ?? 'null')
    return parsed && typeof parsed === 'object' ? (parsed as { userId: string; access: string }) : null
  } catch {
    return null
  }
}

export function saveAccess(saved: { userId: string; access: string }): void {
  localStorage.setItem(KEYS.access, JSON.stringify(saved))
}

// --- Backup / restore ---

// Everything we store, in one object, ready to be saved to a file.
export function getAllData(): BackupData {
  return {
    app: 'gym-buddy',
    version: 1,
    exportedAt: new Date().toISOString(),
    profiles: getProfiles(),
    exercises: getExercises(),
    entries: load<Entry>(KEYS.entries),
    templates: load<Template>(KEYS.templates),
    testResults: load<TestResult>(KEYS.testResults),
  }
}

// Replace everything on this device with the given (already checked) data.
// If saving fails part-way (e.g. the browser is out of space), the old data is
// put back so you never end up with half a backup.
export function replaceAllData(data: BackupData): void {
  const keys = [KEYS.profiles, KEYS.exercises, KEYS.entries, KEYS.templates, KEYS.testResults, KEYS.outbox]
  const previous = keys.map((key) => localStorage.getItem(key))
  try {
    save(KEYS.profiles, data.profiles)
    save(KEYS.exercises, data.exercises)
    save(KEYS.entries, data.entries)
    save(KEYS.templates, data.templates)
    save(KEYS.testResults, data.testResults)
  } catch (error) {
    // Put each one back on its own: if one can't be restored, the others still are.
    keys.forEach((key, i) => {
      const old = previous[i]
      try {
        if (old === null) localStorage.removeItem(key)
        else localStorage.setItem(key, old)
      } catch {
        // keep going with the rest
      }
    })
    throw error
  }
}

// --- Profiles ---

export function getProfiles(): Profile[] {
  // PINs were removed from the app: leave out any that an older version saved.
  return load<Profile & { pinHash?: string; pinSalt?: string }>(KEYS.profiles).map(
    ({ pinHash: _hash, pinSalt: _salt, ...profile }) => profile,
  )
}

export const MAX_PROFILE_NAME_LENGTH = 30

export function addProfile(name: string, colour: string, photo?: string | null): Profile {
  const profile: Profile = {
    id: newId(),
    name: name.trim(),
    colour,
    ...(isValidPhoto(photo) ? { photo } : {}),
  }
  save(KEYS.profiles, [...getProfiles(), profile])
  return profile
}

// Change a profile's name and/or picture. Leave a field out to keep it; pass
// `photo: null` to remove the picture. An empty or too-long name, or a picture
// that isn't a valid small JPEG, is ignored.
export function updateProfile(
  profileId: string,
  changes: { name?: string; photo?: string | null },
): void {
  const name = changes.name?.trim()
  save(
    KEYS.profiles,
    getProfiles().map((p) => {
      if (p.id !== profileId) return p
      const next: Profile = { ...p }
      if (name && name.length <= MAX_PROFILE_NAME_LENGTH) next.name = name
      if (changes.photo === null) delete next.photo
      else if (isValidPhoto(changes.photo)) next.photo = changes.photo
      return next
    }),
  )
}

// Deleting a profile also deletes all of their workouts, plans and challenge results.
export function deleteProfile(profileId: string): void {
  save(
    KEYS.profiles,
    getProfiles().filter((p) => p.id !== profileId),
  )
  save(
    KEYS.entries,
    load<Entry>(KEYS.entries).filter((e) => e.profileId !== profileId),
  )
  save(
    KEYS.templates,
    load<Template>(KEYS.templates).filter((t) => t.profileId !== profileId),
  )
  deleteTestResults(profileId)
  if (getActiveProfileId() === profileId) setActiveProfileId(null)
}

// Save a profile's preferred units. (Their workouts are always stored in kg/km.)
export function setProfileUnits(profileId: string, units: Units): void {
  save(
    KEYS.profiles,
    getProfiles().map((p) =>
      p.id === profileId ? { ...p, weightUnit: units.weight, distanceUnit: units.distance } : p,
    ),
  )
}

// The profile currently selected on this device (remembered between visits).
// Returns null if none is selected, or if the selected one no longer exists.
export function getActiveProfileId(): string | null {
  const id = localStorage.getItem(KEYS.activeProfile)
  return id && getProfiles().some((p) => p.id === id) ? id : null
}

export function setActiveProfileId(profileId: string | null): void {
  if (profileId === null) localStorage.removeItem(KEYS.activeProfile)
  else {
    localStorage.setItem(KEYS.activeProfile, profileId)
    localStorage.setItem(KEYS.lastProfile, profileId)
  }
}

// The profile most recently used on this device. Unlike the active one, it is
// kept after signing out, so the next sign-in can open it straight away.
export function getLastProfileId(): string | null {
  return localStorage.getItem(KEYS.lastProfile)
}

// --- Exercises ---

// Exercises are shared by everyone on the device. The first time the app runs
// (and whenever a later version adds new starter exercises) the starters are
// created. Each starter is only ever added ONCE: the device remembers which
// ones it has already added, so if you rename or delete a built-in exercise it
// does not come back.
export function getExercises(): Exercise[] {
  const saved = load<Exercise>(KEYS.exercises)

  const seeded = new Set(load<string>(KEYS.seededStarters))
  const unseen = STARTER_EXERCISES.filter((s) => !seeded.has(starterKey(s)))
  if (unseen.length === 0) return saved

  // Skip any that are already there (data saved before we kept this list).
  const missing = unseen.filter(
    (starter) => !saved.some((e) => !e.isCustom && e.name === starter.name && e.type === starter.type),
  )
  const all: Exercise[] = [
    ...saved,
    ...missing.map((e) => ({ id: newId(), name: e.name, type: e.type, isCustom: false })),
  ]
  // Quiet: starters are made on every device, so they are not uploaded as changes
  // (online sync reconciles them with the household's copies instead).
  if (missing.length > 0) saveQuiet(KEYS.exercises, all)
  save(KEYS.seededStarters, STARTER_EXERCISES.map(starterKey))
  return all
}
export function addExercise(name: string, type: ExerciseType): Exercise {
  const exercise: Exercise = { id: newId(), name: name.trim(), type, isCustom: true }
  save(KEYS.exercises, [...getExercises(), exercise])
  return exercise
}

// Rename an exercise. (The type can't change, because existing entries
// have already been logged with that type's fields.)
export function renameExercise(exerciseId: string, newName: string): void {
  save(
    KEYS.exercises,
    getExercises().map((e) =>
      e.id === exerciseId ? { ...e, name: newName.trim() } : e,
    ),
  )
}

// Remove an exercise (built-in or your own). Everything logged with it is removed too.
export function deleteExercise(exerciseId: string): void {
  const target = getExercises().find((e) => e.id === exerciseId)
  if (!target) return
  save(
    KEYS.exercises,
    getExercises().filter((e) => e.id !== exerciseId),
  )
  save(
    KEYS.entries,
    load<Entry>(KEYS.entries).filter((e) => e.exerciseId !== exerciseId),
  )
  // Take the exercise out of any templates; a template left empty is removed.
  save(
    KEYS.templates,
    load<Template>(KEYS.templates)
      .map((t) => ({ ...t, exerciseIds: t.exerciseIds.filter((id) => id !== exerciseId) }))
      .filter((t) => t.exerciseIds.length > 0),
  )
}

// --- Templates (saved workout plans, per profile) ---

export function getTemplates(profileId: string): Template[] {
  return load<Template>(KEYS.templates).filter((t) => t.profileId === profileId)
}

export function addTemplate(profileId: string, name: string, exerciseIds: string[]): Template {
  const template: Template = { id: newId(), profileId, name: name.trim(), exerciseIds: [...exerciseIds] }
  save(KEYS.templates, [...load<Template>(KEYS.templates), template])
  return template
}

export function updateTemplate(templateId: string, name: string, exerciseIds: string[]): void {
  save(
    KEYS.templates,
    load<Template>(KEYS.templates).map((t) =>
      t.id === templateId ? { ...t, name: name.trim(), exerciseIds: [...exerciseIds] } : t,
    ),
  )
}

export function deleteTemplate(templateId: string): void {
  save(
    KEYS.templates,
    load<Template>(KEYS.templates).filter((t) => t.id !== templateId),
  )
}

// --- Entries (logged workouts) ---

// Pass an entry without its id; we create the id and return the saved entry.
// "Omit<Entry, 'id'>" would lose the cardio/weights split, so we spell it out
// with a distributive helper type.
type WithoutId<T> = T extends unknown ? Omit<T, 'id'> : never

export function addEntry(entry: WithoutId<Entry>): Entry {
  const saved = { ...entry, id: newId() } as Entry
  save(KEYS.entries, [...load<Entry>(KEYS.entries), saved])
  return saved
}

// All entries for one profile, newest first. Entries on the same date keep
// the order they were saved in, latest first (reverse() runs before the
// stable sort, so ties stay in that order).
export function getEntries(profileId: string): Entry[] {
  return load<Entry>(KEYS.entries)
    .filter((e) => e.profileId === profileId)
    .reverse()
    .sort((a, b) => b.date.localeCompare(a.date))
}

// Replace a saved entry with an edited version (matched by id). The owner,
// exercise and type can't be changed this way: if they differ, nothing happens.
export function updateEntry(updated: Entry): void {
  save(
    KEYS.entries,
    load<Entry>(KEYS.entries).map((e) =>
      e.id === updated.id &&
      e.profileId === updated.profileId &&
      e.exerciseId === updated.exerciseId &&
      e.type === updated.type
        ? updated
        : e,
    ),
  )
}

export function deleteEntry(entryId: string): void {
  save(
    KEYS.entries,
    load<Entry>(KEYS.entries).filter((e) => e.id !== entryId),
  )
}

// Deletes everything a profile has logged, physical challenges included. The profile, its exercise plans and the
// list of exercises stay.
export function deleteAllExerciseData(profileId: string): void {
  save(
    KEYS.entries,
    load<Entry>(KEYS.entries).filter((e) => e.profileId !== profileId),
  )
  deleteTestResults(profileId)
}

// --- Challenge results ---

export function addTestResult(profileId: string, test: FitnessTestId, date: string, value: number): TestResult {
  const result: TestResult = { id: newId(), profileId, test, date, value }
  save(KEYS.testResults, [...load<TestResult>(KEYS.testResults), result])
  return result
}

// All of one profile's results, newest first (like getEntries).
export function getTestResults(profileId: string): TestResult[] {
  return load<TestResult>(KEYS.testResults)
    .filter((r) => r.profileId === profileId)
    .reverse()
    .sort((a, b) => b.date.localeCompare(a.date))
}

export function deleteTestResult(resultId: string): void {
  save(
    KEYS.testResults,
    load<TestResult>(KEYS.testResults).filter((r) => r.id !== resultId),
  )
}

function deleteTestResults(profileId: string): void {
  save(
    KEYS.testResults,
    load<TestResult>(KEYS.testResults).filter((r) => r.profileId !== profileId),
  )
}

// --- Online sync (used by sync.ts; nothing else should call these) ---
//
// The browser copy stays the working copy. Each change is also noted in the
// "outbox"; sync.ts uploads the outbox when it can, and downloads changes made
// on other devices. Deleted rows are sent as "deleted" markers, not erased.

export interface PendingChange {
  table: SyncTable
  id: string
  op: 'upsert' | 'delete'
  n: number // bumps on every new change to the same row, so we never clear a newer one
  row?: unknown // for a delete: the row as it was, so a deleted marker can be written even if the server never saw it
}

type Outbox = Record<string, { op: 'upsert' | 'delete'; n: number; row?: unknown }>

function loadOutbox(): Outbox {
  const raw = localStorage.getItem(KEYS.outbox)
  if (!raw) return {}
  try {
    const parsed: unknown = JSON.parse(raw)
    return typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed) ? (parsed as Outbox) : {}
  } catch {
    return {}
  }
}

const outboxKey = (table: SyncTable, id: string): string => `${table}:${id}`

// JSON with sorted keys, so two copies of a row compare equal whatever order
// their fields were written in.
export function stableStringify(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(',')}]`
  if (typeof value === 'object' && value !== null) {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, v]) => v !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${stableStringify(v)}`).join(',')}}`
  }
  return JSON.stringify(value)
}

// Which rows were added or changed (upsert) or removed (delete).
type RowChange = { id: string; op: 'upsert' | 'delete'; row?: unknown }

function diffRows(before: { id: string }[], after: { id: string }[]): RowChange[] {
  const old = new Map(before.map((r) => [r.id, stableStringify(r)]))
  const changes: RowChange[] = []
  const seen = new Set<string>()
  for (const row of after) {
    seen.add(row.id)
    if (old.get(row.id) !== stableStringify(row)) changes.push({ id: row.id, op: 'upsert' })
  }
  for (const row of before) if (!seen.has(row.id)) changes.push({ id: row.id, op: 'delete', row })
  return changes
}

function noteChanges(table: SyncTable, changes: RowChange[]): void {
  const outbox = loadOutbox()
  for (const { id, op, row } of changes) {
    const key = outboxKey(table, id)
    outbox[key] = { op, n: (outbox[key]?.n ?? 0) + 1, ...(op === 'delete' ? { row } : {}) }
  }
  localStorage.setItem(KEYS.outbox, JSON.stringify(outbox))
}

// Lets sync.ts hear that something changed here, so it can upload soon.
const localChangeListeners = new Set<() => void>()
export function onLocalChange(listener: () => void): () => void {
  localChangeListeners.add(listener)
  return () => localChangeListeners.delete(listener)
}
function announceLocalChange(): void {
  for (const listener of localChangeListeners) listener()
}

export function getPendingChanges(): PendingChange[] {
  return Object.entries(loadOutbox()).map(([key, value]) => {
    const [table, id] = key.split(':') as [SyncTable, string]
    return { table, id, op: value.op, n: value.n, row: value.row }
  })
}

// Forget changes that were uploaded. A change that was edited again while the
// upload was running has a newer `n` and stays queued.
export function clearPendingChanges(done: PendingChange[]): void {
  const outbox = loadOutbox()
  for (const change of done) {
    const key = outboxKey(change.table, change.id)
    if (outbox[key]?.n === change.n) delete outbox[key]
  }
  localStorage.setItem(KEYS.outbox, JSON.stringify(outbox))
}

export function getLocalRows(table: SyncTable): { id: string }[] {
  return load<{ id: string }>(KEY_OF_TABLE[table])
}

// Note every given row (by id) for upload, e.g. the first time a device syncs.
export function queueUpserts(table: SyncTable, ids: string[]): void {
  if (ids.length === 0) return
  noteChanges(table, ids.map((id) => ({ id, op: 'upsert' as const })))
}

// Apply rows downloaded from the online database. A row you changed here that
// hasn't been uploaded yet is left alone (your change wins and gets uploaded).
// Returns true if anything on this device changed.
export function applyRemoteChanges(
  table: SyncTable,
  upserts: { id: string }[],
  deletedIds: string[],
): boolean {
  const key = KEY_OF_TABLE[table]
  const outbox = loadOutbox()
  const rows = new Map(load<{ id: string }>(key).map((r) => [r.id, r]))
  let changed = false
  for (const row of upserts) {
    if (outbox[outboxKey(table, row.id)]) continue
    const existing = rows.get(row.id)
    if (!existing || stableStringify(existing) !== stableStringify(row)) {
      rows.set(row.id, row)
      changed = true
    }
  }
  for (const id of deletedIds) {
    if (outbox[outboxKey(table, id)]) continue
    if (rows.delete(id)) changed = true
  }
  if (changed) saveQuiet(key, [...rows.values()])
  return changed
}

// Does this device hold anything the user created (so a first sync must ask)?
export function hasLocalData(): boolean {
  return (
    load(KEYS.profiles).length > 0 ||
    load(KEYS.entries).length > 0 ||
    load(KEYS.templates).length > 0 ||
    load(KEYS.testResults).length > 0 ||
    load<Exercise>(KEYS.exercises).some((e) => e.isCustom)
  )
}

// Remove everything on this device and forget the sync position (the data
// stays safe in the online database).
export function wipeLocalData(): void {
  for (const key of [
    KEYS.profiles,
    KEYS.exercises,
    KEYS.entries,
    KEYS.templates,
    KEYS.testResults,
    KEYS.outbox,
    KEYS.syncCursor,
    KEYS.syncedTables,
    KEYS.activeProfile,
    KEYS.lastProfile,
    KEYS.drafts,
  ]) {
    localStorage.removeItem(key)
  }
}

export function getSyncCursor(): string | null {
  return localStorage.getItem(KEYS.syncCursor)
}
export function setSyncCursor(cursor: string): void {
  localStorage.setItem(KEYS.syncCursor, cursor)
}
// The lists this device has already downloaded in full. A list added in a later
// version isn't here yet, so it is downloaded from the start: other devices may have
// saved rows in it before this one was updated.
export function getSyncedTables(): string[] {
  const saved = load<string>(KEYS.syncedTables)
  return saved.length > 0 ? saved : ['profiles', 'exercises', 'entries', 'templates'] // the first version's lists
}
export function setSyncedTables(tables: SyncTable[]): void {
  saveQuiet(KEYS.syncedTables, tables)
}
export function getSyncUser(): string | null {
  return localStorage.getItem(KEYS.syncUser)
}
export function setSyncUser(userId: string): void {
  localStorage.setItem(KEYS.syncUser, userId)
}

// The built-in starter exercises are created separately on every device, so a
// device's copy has different ids from the household's. On a device's first
// sync, swap each local starter for the household's matching one (same name and
// type): entries and templates are re-pointed, and a starter that was deleted
// elsewhere is dropped here too. Nothing is queued: the household already has
// these rows.
export function reconcileStarters(
  remote: { id: string; name: string; type: ExerciseType; isCustom: boolean; deleted: boolean }[],
): void {
  const exercises = load<Exercise>(KEYS.exercises)
  const remoteIds = new Set(remote.map((r) => r.id))
  const swap = new Map<string, string | null>() // local id -> remote id (null = delete)
  for (const local of exercises) {
    if (local.isCustom || remoteIds.has(local.id)) continue
    const match = remote.find((r) => !r.isCustom && r.name === local.name && r.type === local.type)
    if (match) swap.set(local.id, match.deleted ? null : match.id)
  }
  if (swap.size === 0) return

  const entries = load<Entry>(KEYS.entries)
  // A starter deleted elsewhere is only dropped if nothing here uses it.
  for (const [localId, target] of [...swap]) {
    if (target === null && entries.some((e) => e.exerciseId === localId)) swap.delete(localId)
  }
  saveQuiet(
    KEYS.exercises,
    exercises.filter((e) => !(swap.has(e.id) && swap.get(e.id) !== undefined)),
  )
  saveQuiet(
    KEYS.entries,
    entries.map((e) => (swap.get(e.exerciseId) ? { ...e, exerciseId: swap.get(e.exerciseId)! } : e)),
  )
  saveQuiet(
    KEYS.templates,
    load<Template>(KEYS.templates).map((t) => ({
      ...t,
      exerciseIds: [...new Set(t.exerciseIds.map((id) => swap.get(id) ?? id))],
    })),
  )
}
