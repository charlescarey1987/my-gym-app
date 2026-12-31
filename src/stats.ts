// Pure calculation helpers for the progress charts. They only take data in and
// give numbers back (no screen or storage code), which makes them easy to test.

import { weekOf } from './dates.ts'
import { toSetReps, toSets, type BodyweightEntry, type CardioEntry, type Entry, type WeightsEntry } from './types.ts'

export interface DayPoint {
  date: string // YYYY-MM-DD
  value: number
}

export function onlyCardio(entries: Entry[]): CardioEntry[] {
  return entries.filter((e): e is CardioEntry => e.type === 'cardio')
}

export function onlyWeights(entries: Entry[]): WeightsEntry[] {
  return entries.filter((e): e is WeightsEntry => e.type === 'weights')
}

export function onlyBodyweight(entries: Entry[]): BodyweightEntry[] {
  return entries.filter((e): e is BodyweightEntry => e.type === 'bodyweight')
}

// The reps completed in one body weight entry: every set added up (10 reps x 3 sets = 30).
export function totalReps(entry: BodyweightEntry): number {
  return toSetReps(entry).reduce((sum, reps) => sum + reps, 0)
}

// Everything logged on the most recent workout date, grouped by exercise, in the
// order it was logged. Expects entries newest first, as getEntries gives them.
export function lastWorkout(entries: Entry[]): { date: string; exercises: Entry[][] } | null {
  if (entries.length === 0) return null
  const date = entries[0].date
  const groups = new Map<string, Entry[]>()
  for (const entry of entries.filter((e) => e.date === date).reverse()) {
    groups.set(entry.exerciseId, [...(groups.get(entry.exerciseId) ?? []), entry])
  }
  return { date, exercises: [...groups.values()] }
}

// Combine several entries on the same date into one number, oldest date first.
export function byDay<T extends { date: string }>(
  items: T[],
  combine: (sameDay: T[]) => number,
): DayPoint[] {
  const groups = new Map<string, T[]>()
  for (const item of items) {
    groups.set(item.date, [...(groups.get(item.date) ?? []), item])
  }
  return [...groups.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, sameDay]) => ({ date, value: combine(sameDay) }))
}

// Weights: the heaviest weight lifted each day.
export function heaviestByDay(entries: WeightsEntry[]): DayPoint[] {
  return byDay(entries, (day) => Math.max(...day.map((e) => e.weightKg)))
}

// Weights: total volume each day = weight x reps for every set, added up.
export function volumeByDay(entries: WeightsEntry[]): DayPoint[] {
  return byDay(entries, (day) => day.reduce((sum, e) => sum + toSets(e).reduce((total, s) => total + s.weightKg * s.reps, 0), 0))
}

// Body weight: total reps completed each day (reps x sets, added up).
export function repsByDay(entries: BodyweightEntry[]): DayPoint[] {
  return byDay(entries, (day) => day.reduce((sum, e) => sum + totalReps(e), 0))
}

// Cardio: total distance each day.
export function distanceByDay(entries: CardioEntry[]): DayPoint[] {
  return byDay(entries, (day) => day.reduce((sum, e) => sum + e.distanceKm, 0))
}

// Cardio: pace each day in minutes per km (lower is faster).
export function paceByDay(entries: CardioEntry[]): DayPoint[] {
  return byDay(entries, (day) => {
    const minutes = day.reduce((sum, e) => sum + e.durationMin, 0)
    const km = day.reduce((sum, e) => sum + e.distanceKm, 0)
    return minutes / km
  })
}

// --- Personal bests ---

export interface WeightsBest {
  type: 'weights'
  exerciseId: string
  heaviestKg: number
  heaviestDate: string
}

export interface CardioBest {
  type: 'cardio'
  exerciseId: string
  longestKm: number
  longestDate: string
  fastestPace: number // minutes per km, lower is faster
  fastestDate: string
}

export interface BodyweightBest {
  type: 'bodyweight'
  exerciseId: string
  mostReps: number // most reps completed in a single session (reps x sets)
  mostRepsDate: string
}

export type PersonalBest = WeightsBest | CardioBest | BodyweightBest

// The day a best was set; the later one, if there are two (longest and fastest).
export function bestDate(best: PersonalBest): string {
  if (best.type === 'weights') return best.heaviestDate
  if (best.type === 'bodyweight') return best.mostRepsDate
  return best.longestDate > best.fastestDate ? best.longestDate : best.fastestDate
}

// The best result for every exercise in the list. When two sessions tie, the
// date shown is the first time the record was reached.
export function personalBests(entries: Entry[]): PersonalBest[] {
  const oldestFirst = [...entries].sort((a, b) => a.date.localeCompare(b.date))
  const bests = new Map<string, PersonalBest>()

  for (const entry of oldestFirst) {
    const current = bests.get(entry.exerciseId)

    if (entry.type === 'weights') {
      if (!current) {
        bests.set(entry.exerciseId, {
          type: 'weights',
          exerciseId: entry.exerciseId,
          heaviestKg: entry.weightKg,
          heaviestDate: entry.date,
        })
      } else if (current.type === 'weights' && entry.weightKg > current.heaviestKg) {
        current.heaviestKg = entry.weightKg
        current.heaviestDate = entry.date
      }
    } else if (entry.type === 'bodyweight') {
      const reps = totalReps(entry)
      if (!current) {
        bests.set(entry.exerciseId, {
          type: 'bodyweight',
          exerciseId: entry.exerciseId,
          mostReps: reps,
          mostRepsDate: entry.date,
        })
      } else if (current.type === 'bodyweight' && reps > current.mostReps) {
        current.mostReps = reps
        current.mostRepsDate = entry.date
      }
    } else {
      const pace = entry.durationMin / entry.distanceKm
      if (!current) {
        bests.set(entry.exerciseId, {
          type: 'cardio',
          exerciseId: entry.exerciseId,
          longestKm: entry.distanceKm,
          longestDate: entry.date,
          fastestPace: pace,
          fastestDate: entry.date,
        })
      } else if (current.type === 'cardio') {
        if (entry.distanceKm > current.longestKm) {
          current.longestKm = entry.distanceKm
          current.longestDate = entry.date
        }
        if (pace < current.fastestPace) {
          current.fastestPace = pace
          current.fastestDate = entry.date
        }
      }
    }
  }
  return [...bests.values()]
}

// A personal best that has just been beaten.
export interface NewBest {
  exerciseId: string
  kind: 'heaviest' | 'reps' | 'longest' | 'fastest'
  value: number
  previous: number
}

// Which personal bests the `added` entries beat, compared with everything logged
// before them. The first time you do an exercise there is nothing to beat, so
// that doesn't count.
export function newBests(before: Entry[], added: Entry[]): NewBest[] {
  const old = new Map(personalBests(before).map((best) => [best.exerciseId, best]))
  const beaten: NewBest[] = []
  for (const best of personalBests(added)) {
    const { exerciseId } = best
    const previous = old.get(exerciseId)
    if (best.type === 'weights' && previous?.type === 'weights') {
      if (best.heaviestKg > previous.heaviestKg) beaten.push({ exerciseId, kind: 'heaviest', value: best.heaviestKg, previous: previous.heaviestKg })
    } else if (best.type === 'bodyweight' && previous?.type === 'bodyweight') {
      if (best.mostReps > previous.mostReps) beaten.push({ exerciseId, kind: 'reps', value: best.mostReps, previous: previous.mostReps })
    } else if (best.type === 'cardio' && previous?.type === 'cardio') {
      if (best.longestKm > previous.longestKm) beaten.push({ exerciseId, kind: 'longest', value: best.longestKm, previous: previous.longestKm })
      if (best.fastestPace < previous.fastestPace) beaten.push({ exerciseId, kind: 'fastest', value: best.fastestPace, previous: previous.fastestPace })
    }
  }
  return beaten
}

// The ids of the entries that beat a personal best on the day they were done.
// Expects entries newest first, as getEntries gives them.
export function bestEntryIds(entries: Entry[]): Set<string> {
  const ids = new Set<string>()
  const soFar = new Map<string, Entry[]>() // for each exercise, the entries holding its bests
  for (const entry of [...entries].reverse()) {
    const holders = soFar.get(entry.exerciseId)
    const beaten = holders ? newBests(holders, [entry]) : []
    if (beaten.length > 0) ids.add(entry.id)
    if (!holders || beaten.length > 0) soFar.set(entry.exerciseId, [...(holders ?? []), entry])
  }
  return ids
}

// How many different days have entries, optionally only on or after `since`.
export function daysTrained(entries: Entry[], since?: string): number {
  const days = new Set(entries.filter((e) => !since || e.date >= since).map((e) => e.date))
  return days.size
}

// How many weeks in a row (Monday to Sunday) have at least one workout. A week
// that has only just started doesn't break the streak before it has a workout.
export function weekStreak(entries: Entry[], today: Date = new Date()): number {
  const days = new Set(entries.map((e) => e.date))
  const trainedInWeek = (weeksAgo: number): boolean =>
    weekOf(new Date(today.getFullYear(), today.getMonth(), today.getDate() - weeksAgo * 7)).some((d) => days.has(d))

  let streak = trainedInWeek(0) ? 1 : 0
  for (let week = 1; trainedInWeek(week); week++) streak++
  return streak
}

// 5.5 -> "5:30" (minutes:seconds per km)
export function formatPace(minPerKm: number): string {
  let minutes = Math.floor(minPerKm)
  let seconds = Math.round((minPerKm - minutes) * 60)
  if (seconds === 60) {
    minutes += 1
    seconds = 0
  }
  return `${minutes}:${String(seconds).padStart(2, '0')}`
}

// Round to at most 2 decimals and drop trailing zeros: 12.5, 7, 3.33
export function round2(n: number): number {
  return Math.round(n * 100) / 100
}
