// Turning data into text for the screens.

import type { Entry } from './types.ts'
import { formatDistance, formatWeight, type Units } from './units.ts'

// '2026-12-20' -> 'Sun, 20 Dec 2026'. We build the date from its parts so the
// browser's timezone can't shift it by a day.
export function formatDate(isoDate: string): string {
  const [year, month, day] = isoDate.split('-').map(Number)
  return new Date(year, month - 1, day).toLocaleDateString(undefined, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
}

// "60 kg x 8 reps x 3 sets" or "5 km in 30 min - difficulty setting 6",
// shown in the person's own units.
export function describeEntry(entry: Entry, units: Units): string {
  if (entry.type === 'cardio') {
    return `${formatDistance(entry.distanceKm, units.distance)} in ${entry.durationMin} min - difficulty setting ${entry.difficulty}`
  }
  if (entry.type === 'bodyweight') {
    return `${entry.reps} reps x ${entry.sets} sets (${entry.reps * entry.sets} total)`
  }
  return `${formatWeight(entry.weightKg, units.weight)} x ${entry.reps} reps x ${entry.sets} sets`
}
