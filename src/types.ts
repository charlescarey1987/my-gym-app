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
  weightUnit?: WeightUnit // missing means kg
  distanceUnit?: DistanceUnit // missing means km
}

// The two kinds of exercise. A "union type": it can only be one of these two words.
export type ExerciseType = 'cardio' | 'weights'

// Something you can do at the gym, e.g. "Running" or "Bench Press".
export interface Exercise {
  id: string
  name: string
  type: ExerciseType
  isCustom: boolean // false for the built-in starter exercises, true for ones you add
}

// The longest note you can write on an entry.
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
  difficulty: number // 1 (easy) to 10 (very hard)
}

// One weights exercise: e.g. 60 kg x 8 reps x 3 sets.
export interface WeightsEntry extends EntryBase {
  type: 'weights'
  weightKg: number
  reps: number
  sets: number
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

// Everything the app stores, as saved to / loaded from a backup file.
export interface BackupData {
  app: 'gym-buddy'
  version: 1
  exportedAt: string // when the backup was made (ISO date and time)
  profiles: Profile[]
  exercises: Exercise[]
  entries: Entry[]
  templates: Template[]
}

// An entry is either a cardio one or a weights one.
// The 'type' field lets TypeScript know which fields are available.
export type Entry = CardioEntry | WeightsEntry
