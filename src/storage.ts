// The ONLY file that reads or writes saved data.
// Right now it saves to the browser's localStorage. Later we can swap the
// inside of these functions for an online database without touching any screens.

import { isValidPhoto } from './photo.ts'
import type { BackupData, Entry, Exercise, ExerciseType, Profile, Template } from './types.ts'
import type { Units } from './units.ts'

const KEYS = {
  profiles: 'gym.profiles',
  exercises: 'gym.exercises',
  entries: 'gym.entries',
  activeProfile: 'gym.activeProfileId',
  restSeconds: 'gym.restSeconds',
  templates: 'gym.templates',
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

function save<T>(key: string, items: T[]): void {
  localStorage.setItem(key, JSON.stringify(items))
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
  }
}

// Replace everything on this device with the given (already checked) data.
// If saving fails part-way (e.g. the browser is out of space), the old data is
// put back so you never end up with half a backup.
export function replaceAllData(data: BackupData): void {
  const keys = [KEYS.profiles, KEYS.exercises, KEYS.entries, KEYS.templates]
  const previous = keys.map((key) => localStorage.getItem(key))
  try {
    save(KEYS.profiles, data.profiles)
    save(KEYS.exercises, data.exercises)
    save(KEYS.entries, data.entries)
    save(KEYS.templates, data.templates)
  } catch (error) {
    keys.forEach((key, i) => {
      const old = previous[i]
      if (old === null) localStorage.removeItem(key)
      else localStorage.setItem(key, old)
    })
    throw error
  }
}

// --- Profiles ---

export function getProfiles(): Profile[] {
  return load<Profile>(KEYS.profiles)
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

// Deleting a profile also deletes all of their workout entries.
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
  else localStorage.setItem(KEYS.activeProfile, profileId)
}

// --- Exercises ---

// Exercises are shared by everyone on the device. On first run, the starter
// exercises are created and saved. If a later version of the app adds new
// starter exercises, they are added too. That is safe because built-in
// exercises can never be deleted or renamed, so a missing one always means the
// data was saved before it existed.
export function getExercises(): Exercise[] {
  const saved = load<Exercise>(KEYS.exercises)

  const missing = STARTER_EXERCISES.filter(
    (starter) => !saved.some((e) => !e.isCustom && e.name === starter.name && e.type === starter.type),
  )
  if (missing.length === 0) return saved

  const all: Exercise[] = [
    ...saved,
    ...missing.map((e) => ({ id: newId(), name: e.name, type: e.type, isCustom: false })),
  ]
  save(KEYS.exercises, all)
  return all
}

export function addExercise(name: string, type: ExerciseType): Exercise {
  const exercise: Exercise = { id: newId(), name: name.trim(), type, isCustom: true }
  save(KEYS.exercises, [...getExercises(), exercise])
  return exercise
}

// Rename a custom exercise. (The type can't change, because existing entries
// have already been logged with that type's fields.)
export function renameExercise(exerciseId: string, newName: string): void {
  save(
    KEYS.exercises,
    getExercises().map((e) =>
      e.id === exerciseId && e.isCustom ? { ...e, name: newName.trim() } : e,
    ),
  )
}

// Only custom exercises can be removed. Their logged entries are removed too.
export function deleteExercise(exerciseId: string): void {
  const target = getExercises().find((e) => e.id === exerciseId)
  if (!target || !target.isCustom) return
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
