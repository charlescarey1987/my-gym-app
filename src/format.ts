// Turning data into text for the screens.

import { totalReps } from './stats.ts'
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

// 'Today', 'Yesterday', '3 days ago', '2 weeks ago', then the date itself.
export function describeDaysAgo(isoDate: string, today: string): string {
  const days = Math.round((Date.parse(today) - Date.parse(isoDate)) / 86_400_000)
  if (days < 0 || days >= 28) return formatDate(isoDate)
  if (days === 0) return 'Today'
  if (days === 1) return 'Yesterday'
  if (days < 14) return `${days} days ago`
  return `${Math.floor(days / 7)} weeks ago`
}

function countSets(sets: number): string {
  return `${sets} ${sets === 1 ? 'set' : 'sets'}`
}

// "60 kg x 8 reps x 3 sets", "60 kg x 10, 8 reps (2 sets)",
// "60 kg x 10, 70 kg x 8 (2 sets)" or "5 km in 30 min - difficulty setting 6",
// shown in the person's own units.
export function describeEntry(entry: Entry, units: Units): string {
  if (entry.type === 'cardio') {
    return `${formatDistance(entry.distanceKm, units.distance)} in ${entry.durationMin} min - difficulty setting ${entry.difficulty}`
  }
  if (entry.type === 'bodyweight') {
    if (entry.setReps) return `${entry.setReps.join(', ')} reps (${countSets(entry.sets)}, ${totalReps(entry)} total)`
    return `${entry.reps} reps x ${countSets(entry.sets)} (${entry.reps * entry.sets} total)`
  }
  const weight = formatWeight(entry.weightKg, units.weight)
  if (entry.setDetails) {
    const sameWeight = entry.setDetails.every((s) => s.weightKg === entry.weightKg)
    const list = sameWeight
      ? `${weight} x ${entry.setDetails.map((s) => s.reps).join(', ')} reps`
      : entry.setDetails.map((s) => `${formatWeight(s.weightKg, units.weight)} x ${s.reps}`).join(', ')
    return `${list} (${countSets(entry.sets)})`
  }
  return `${weight} x ${entry.reps} reps x ${countSets(entry.sets)}`
}
