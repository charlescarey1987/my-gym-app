// The shapes of all the data in the app.
// An "interface" describes what fields an object must have, and what type each one is.

// Which units a person likes to see. Workouts are always STORED in kg and km;
// these only change what is shown and what you type.
export type WeightUnit = 'kg' | 'lb'
export type DistanceUnit = 'km' | 'mi'

// A person using the app. Everyone's workouts are linked to their profile id.
export interface Profile {
  id: string
  name: string
  colour: string // e.g. '#4f8cff', used to tell profiles apart visually
  photo?: string // small JPEG data URL (see photo.ts); missing means show the initial
  weightUnit?: WeightUnit // missing means kg
  distanceUnit?: DistanceUnit // missing means km
}

// The kinds of exercise. A "union type": it can only be one of these words.
//   cardio     -> distance, time, difficulty
//   weights    -> weight, reps, sets
//   bodyweight -> reps, sets (push-ups, pull-ups...)
export type ExerciseType = 'cardio' | 'weights' | 'bodyweight'

// Every kind of exercise, in the order screens list them, with the name shown
// to people. Screens loop over this, so adding a new kind only needs a line here.
export const EXERCISE_TYPES: { type: ExerciseType; title: string }[] = [
  { type: 'cardio', title: 'Cardio' },
  { type: 'weights', title: 'Weights' },
  { type: 'bodyweight', title: 'Body Weight' },
]

// Something you can do at the gym, e.g. "Running" or "Bench Press".
export interface Exercise {
  id: string
  name: string
  type: ExerciseType
  isCustom: boolean // false for the built-in starter exercises, true for ones you add
}

// The longest note you can write on an entry.
export const MAX_DIFFICULTY = 100 // highest cardio machine difficulty setting
export const MAX_NOTES_LENGTH = 200

// Fields shared by every logged workout entry.
interface EntryBase {
  id: string
  profileId: string // who did it
  exerciseId: string // which exercise
  date: string // ISO date text, e.g. '2026-12-20'
  notes?: string // optional free text, e.g. "felt strong, left shoulder tight". Missing if none.
}

// One cardio session.
export interface CardioEntry extends EntryBase {
  type: 'cardio'
  distanceKm: number
  durationMin: number
  difficulty: number // the machine's difficulty setting, 1 to MAX_DIFFICULTY
}

// One set of a weights exercise.
export interface WeightsSet {
  weightKg: number
  reps: number
}

// One weights exercise: e.g. 60 kg x 8 reps x 3 sets. When the sets were not all
// the same, `setDetails` lists each one, and `weightKg` and `reps` are those of
// the heaviest set.
export interface WeightsEntry extends EntryBase {
  type: 'weights'
  weightKg: number
  reps: number
  sets: number
  setDetails?: WeightsSet[] // missing means every set was the same
}

type SavedSets = Pick<WeightsEntry, 'weightKg' | 'reps' | 'sets' | 'setDetails'>

function heaviestSet(list: WeightsSet[]): WeightsSet {
  return list.reduce((best, set) => (set.weightKg > best.weightKg ? set : best))
}

// Each set -> the fields to save. (Needs at least one set.)
export function fromSets(list: WeightsSet[]): SavedSets {
  const same = list.every((s) => s.weightKg === list[0].weightKg && s.reps === list[0].reps)
  return { ...heaviestSet(list), sets: list.length, ...(same ? {} : { setDetails: list }) }
}

// Each set of a saved entry, in order.
export function toSets(entry: SavedSets): WeightsSet[] {
  return entry.setDetails ?? Array.from({ length: entry.sets }, () => ({ weightKg: entry.weightKg, reps: entry.reps }))
}

// Checks a list of sets from a file or the online database. Returns null if it is
// damaged or doesn't fit the rest of its entry.
export function parseSetDetails(value: unknown, entry: SavedSets): WeightsSet[] | null {
  if (!Array.isArray(value) || value.length === 0 || value.length !== entry.sets) return null
  const list: WeightsSet[] = []
  for (const raw of value as unknown[]) {
    const { weightKg, reps } = (raw ?? {}) as Record<string, unknown>
    if (typeof weightKg !== 'number' || !Number.isFinite(weightKg) || weightKg < 0) return null
    if (typeof reps !== 'number' || !Number.isInteger(reps) || reps < 1) return null
    list.push({ weightKg, reps })
  }
  const top = heaviestSet(list)
  return top.weightKg === entry.weightKg && top.reps === entry.reps ? list : null
}

// One body weight exercise (no added weight): e.g. 10 reps x 3 sets of push-ups.
// When the sets were not all the same, `setReps` lists the reps of each one, and
// `reps` is the most done in one set.
export interface BodyweightEntry extends EntryBase {
  type: 'bodyweight'
  reps: number
  sets: number
  setReps?: number[] // missing means every set was the same
}

type SavedReps = Pick<BodyweightEntry, 'reps' | 'sets' | 'setReps'>

// The reps of each set -> the fields to save. (Needs at least one set.)
export function fromSetReps(list: number[]): SavedReps {
  const same = list.every((reps) => reps === list[0])
  return { reps: Math.max(...list), sets: list.length, ...(same ? {} : { setReps: list }) }
}

// The reps of each set of a saved entry, in order.
export function toSetReps(entry: SavedReps): number[] {
  return entry.setReps ?? Array<number>(entry.sets).fill(entry.reps)
}

// Checks a list from a file or the online database, like parseSetDetails.
export function parseSetReps(value: unknown, entry: SavedReps): number[] | null {
  if (!Array.isArray(value) || value.length === 0 || value.length !== entry.sets) return null
  const list = value as unknown[]
  if (!list.every((reps): reps is number => typeof reps === 'number' && Number.isInteger(reps) && reps >= 1)) return null
  return Math.max(...list) === entry.reps ? list : null
}

// The longest name a workout template can have.
export const MAX_TEMPLATE_NAME_LENGTH = 40

// A saved workout plan, e.g. "Push day": a named list of exercises, in order.
// Each template belongs to one profile.
export interface Template {
  id: string
  profileId: string
  name: string
  exerciseIds: string[]
}

// The physical challenges on the Challenge page (see fitness-tests.ts).
export type FitnessTestId =
  | 'situps-2min'
  | 'pressups-2min'
  | 'pullups-2min'
  | 'dips-2min'
  | 'squats-2min'
  | 'plank'
  | 'run-1.5mile'
  | 'marathon'
  | 'grip'
  | 'standing-jump'

// One result of a physical challenge.
export interface TestResult {
  id: string
  profileId: string
  test: FitnessTestId
  date: string // e.g. '2026-12-31'
  value: number // reps, seconds, kg or cm, depending on the test
}

// Everything the app stores, as saved to / loaded from a backup file.
export interface BackupData {
  app: 'gym-buddy'
  version: 1
  exportedAt: string // when the backup was made (ISO date and time)
  profiles: Profile[]
  exercises: Exercise[]
  entries: Entry[]
  templates: Template[]
  testResults: TestResult[]
}

// An entry is a cardio, weights or body weight one.
// The 'type' field lets TypeScript know which fields are available.
export type Entry = CardioEntry | WeightsEntry | BodyweightEntry
