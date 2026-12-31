// Checks a backup file before we trust it. A file you pick could be anything
// (damaged, edited by hand, or not ours at all), so every field is verified and
// we build clean copies containing only the fields we know about.

import { isTestId, isTestValue } from './fitness-tests.ts'
import { isValidPhoto } from './photo.ts'
import {
  EXERCISE_TYPES,
  MAX_DIFFICULTY,
  MAX_NOTES_LENGTH,
  MAX_TEMPLATE_NAME_LENGTH,
  type BackupData,
  type Entry,
  type Exercise,
  type Profile,
  type Template,
  type TestResult,
  parseSetDetails,
  parseSetReps,
} from './types.ts'

type Raw = Record<string, unknown>

function isRecord(value: unknown): value is Raw {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function text(value: unknown, maxLength = 100): string | null {
  return typeof value === 'string' && value.trim() !== '' && value.length <= maxLength
    ? value
    : null
}

function isValidDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const [year, month, day] = value.split('-').map(Number)
  const d = new Date(year, month - 1, day)
  return d.getFullYear() === year && d.getMonth() === month - 1 && d.getDate() === day
}

function isWhole(value: unknown, min: number, max = Infinity): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max
}

function isNumber(value: unknown, min: number, minInclusive: boolean): value is number {
  return (
    typeof value === 'number' &&
    Number.isFinite(value) &&
    (minInclusive ? value >= min : value > min)
  )
}

// Returns the cleaned data, or a plain-English message saying what is wrong.
export function parseBackup(fileText: string): BackupData | string {
  let data: unknown
  try {
    data = JSON.parse(fileText)
  } catch {
    return "This file isn't a valid backup (it can't be read as JSON)."
  }
  if (!isRecord(data) || data.app !== 'gym-buddy') {
    return "This file isn't a Gym Buddy backup."
  }
  if (data.version !== 1) {
    return 'This backup was made by a different version of the app and cannot be read.'
  }
  if (
    !Array.isArray(data.profiles) ||
    !Array.isArray(data.exercises) ||
    !Array.isArray(data.entries)
  ) {
    return 'This backup is missing some of its data.'
  }

  // --- Profiles ---
  const profiles: Profile[] = []
  const profileIds = new Set<string>()
  for (const [i, raw] of data.profiles.entries()) {
    const label = `Profile ${i + 1}`
    if (!isRecord(raw)) return `${label} is damaged.`
    const id = text(raw.id)
    const name = text(raw.name, 30)
    // Colours are checked strictly because they are used in styles and charts.
    const colour = typeof raw.colour === 'string' && /^#[0-9a-fA-F]{6}$/.test(raw.colour) ? raw.colour : null
    if (!id || !name || !colour) return `${label} has a missing or invalid field.`
    if (profileIds.has(id)) return `${label} is a duplicate.`
    profileIds.add(id)

    // Unit settings are optional (older backups don't have them).
    const weightUnit = raw.weightUnit
    const distanceUnit = raw.distanceUnit
    if (weightUnit !== undefined && weightUnit !== 'kg' && weightUnit !== 'lb') {
      return `${label} has an invalid weight unit.`
    }
    if (distanceUnit !== undefined && distanceUnit !== 'km' && distanceUnit !== 'mi') {
      return `${label} has an invalid distance unit.`
    }
    // The picture is optional too, and must be a small JPEG data URL.
    const photo = raw.photo
    if (photo !== undefined && !isValidPhoto(photo)) {
      return `${label} has an invalid picture.`
    }
    profiles.push({
      id,
      name,
      colour,
      ...(photo ? { photo } : {}),
      ...(weightUnit ? { weightUnit } : {}),
      ...(distanceUnit ? { distanceUnit } : {}),
    })
  }

  // --- Exercises ---
  const exercises: Exercise[] = []
  const exerciseById = new Map<string, Exercise>()
  for (const [i, raw] of data.exercises.entries()) {
    const label = `Exercise ${i + 1}`
    if (!isRecord(raw)) return `${label} is damaged.`
    const id = text(raw.id)
    const name = text(raw.name, 40)
    const type = EXERCISE_TYPES.find((t) => t.type === raw.type)?.type ?? null
    if (!id || !name || !type || typeof raw.isCustom !== 'boolean') {
      return `${label} has a missing or invalid field.`
    }
    if (exerciseById.has(id)) return `${label} is a duplicate.`
    const exercise: Exercise = { id, name, type, isCustom: raw.isCustom }
    exerciseById.set(id, exercise)
    exercises.push(exercise)
  }

  // --- Templates (optional: older backups don't have them) ---
  const templates: Template[] = []
  const templateIds = new Set<string>()
  const rawTemplates: unknown = data.templates ?? []
  if (!Array.isArray(rawTemplates)) return 'This backup has damaged exercise plans.'
  for (const [i, raw] of rawTemplates.entries()) {
    const label = `Exercise plan ${i + 1}`
    if (!isRecord(raw)) return `${label} is damaged.`
    const id = text(raw.id)
    const profileId = text(raw.profileId)
    const name = text(raw.name, MAX_TEMPLATE_NAME_LENGTH)
    if (!id || !profileId || !name || !Array.isArray(raw.exerciseIds)) {
      return `${label} has a missing or invalid field.`
    }
    if (templateIds.has(id)) return `${label} is a duplicate.`
    templateIds.add(id)
    if (!profileIds.has(profileId)) return `${label} belongs to a profile that isn't in the backup.`

    const exerciseIds: string[] = []
    for (const rawExerciseId of raw.exerciseIds) {
      const exerciseId = text(rawExerciseId)
      if (!exerciseId || !exerciseById.has(exerciseId)) return `${label} uses an exercise that isn't in the backup.`
      if (exerciseIds.includes(exerciseId)) return `${label} lists the same exercise twice.`
      exerciseIds.push(exerciseId)
    }
    if (exerciseIds.length === 0) return `${label} has no exercises.`
    templates.push({ id, profileId, name, exerciseIds })
  }

  // --- Entries ---
  const entries: Entry[] = []
  const entryIds = new Set<string>()
  for (const [i, raw] of data.entries.entries()) {
    const label = `Workout entry ${i + 1}`
    if (!isRecord(raw)) return `${label} is damaged.`
    const id = text(raw.id)
    const profileId = text(raw.profileId)
    const exerciseId = text(raw.exerciseId)
    if (!id || !profileId || !exerciseId || !isValidDate(raw.date)) {
      return `${label} has a missing or invalid field.`
    }
    if (entryIds.has(id)) return `${label} is a duplicate.`
    entryIds.add(id)
    if (!profileIds.has(profileId)) return `${label} belongs to a profile that isn't in the backup.`
    const exercise = exerciseById.get(exerciseId)
    if (!exercise) return `${label} uses an exercise that isn't in the backup.`
    if (raw.type !== exercise.type) return `${label} doesn't match its exercise type.`

    // Notes are optional. A note that is only spaces is treated as no note.
    if (raw.notes !== undefined && typeof raw.notes !== 'string') return `${label} has invalid notes.`
    const notes = raw.notes?.trim()
    if (notes && notes.length > MAX_NOTES_LENGTH) return `${label} has a note that is too long.`

    const base = { id, profileId, exerciseId, date: raw.date, ...(notes ? { notes } : {}) }
    if (raw.type === 'cardio') {
      if (
        !isNumber(raw.distanceKm, 0, false) ||
        !isNumber(raw.durationMin, 0, false) ||
        !isWhole(raw.difficulty, 1, MAX_DIFFICULTY)
      ) {
        return `${label} has invalid cardio numbers.`
      }
      entries.push({
        ...base,
        type: 'cardio',
        distanceKm: raw.distanceKm,
        durationMin: raw.durationMin,
        difficulty: raw.difficulty,
      })
    } else if (raw.type === 'bodyweight') {
      if (!isWhole(raw.reps, 1) || !isWhole(raw.sets, 1)) {
        return `${label} has invalid body weight numbers.`
      }
      const numbers = { reps: raw.reps, sets: raw.sets }
      const setReps = raw.setReps === undefined ? undefined : parseSetReps(raw.setReps, numbers)
      if (setReps === null) return `${label} has invalid sets.`
      entries.push({ ...base, type: 'bodyweight', ...numbers, ...(setReps ? { setReps } : {}) })
    } else {
      if (!isNumber(raw.weightKg, 0, true) || !isWhole(raw.reps, 1) || !isWhole(raw.sets, 1)) {
        return `${label} has invalid weights numbers.`
      }
      const numbers = { weightKg: raw.weightKg, reps: raw.reps, sets: raw.sets }
      const setDetails = raw.setDetails === undefined ? undefined : parseSetDetails(raw.setDetails, numbers)
      if (setDetails === null) return `${label} has invalid sets.`
      entries.push({
        ...base,
        type: 'weights',
        ...numbers,
        ...(setDetails ? { setDetails } : {}),
      })
    }
  }

  // --- Challenge results (optional: older backups don't have them) ---
  const testResults: TestResult[] = []
  const testResultIds = new Set<string>()
  const rawResults: unknown = data.testResults ?? []
  if (!Array.isArray(rawResults)) return 'This backup has damaged challenge results.'
  for (const [i, raw] of rawResults.entries()) {
    const label = `Challenge result ${i + 1}`
    if (!isRecord(raw)) return `${label} is damaged.`
    const id = text(raw.id)
    const profileId = text(raw.profileId)
    if (!id || !profileId || !isTestId(raw.test) || !isValidDate(raw.date) || !isTestValue(raw.value)) {
      return `${label} has a missing or invalid field.`
    }
    if (testResultIds.has(id)) return `${label} is a duplicate.`
    testResultIds.add(id)
    if (!profileIds.has(profileId)) return `${label} belongs to a profile that isn't in the backup.`
    testResults.push({ id, profileId, test: raw.test, date: raw.date, value: raw.value })
  }

  return {
    app: 'gym-buddy',
    version: 1,
    exportedAt: typeof data.exportedAt === 'string' ? data.exportedAt : '',
    profiles,
    exercises,
    entries,
    templates,
    testResults,
  }
}
