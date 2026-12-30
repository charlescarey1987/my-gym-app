import { describe, expect, it } from 'vitest'
import { describeDaysAgo, describeEntry, formatDate } from './format.ts'
import { fromSetReps, fromSets, type Entry } from './types.ts'

const base = { id: 'x', profileId: 'p', exerciseId: 'e', date: '2026-12-20' }
const metric = { weight: 'kg', distance: 'km' } as const
const imperial = { weight: 'lb', distance: 'mi' } as const

describe('describeEntry', () => {
  it('describes a weights entry in the profile\'s weight unit', () => {
    const entry: Entry = { ...base, type: 'weights', weightKg: 60, reps: 8, sets: 3 }
    expect(describeEntry(entry, metric)).toBe('60 kg x 8 reps x 3 sets')
    expect(describeEntry(entry, imperial)).toBe('132.28 lb x 8 reps x 3 sets')
  })

  it('lists each set when they were different, and says "1 set"', () => {
    const sameWeight: Entry = { ...base, type: 'weights', ...fromSets([{ weightKg: 60, reps: 10 }, { weightKg: 60, reps: 8 }]) }
    expect(describeEntry(sameWeight, metric)).toBe('60 kg x 10, 8 reps (2 sets)')
    const different: Entry = { ...base, type: 'weights', ...fromSets([{ weightKg: 60, reps: 10 }, { weightKg: 70, reps: 8 }]) }
    expect(describeEntry(different, metric)).toBe('60 kg x 10, 70 kg x 8 (2 sets)')
    expect(describeEntry(different, imperial)).toBe('132.28 lb x 10, 154.32 lb x 8 (2 sets)')
    expect(describeEntry({ ...base, type: 'weights', weightKg: 60, reps: 8, sets: 1 }, metric)).toBe('60 kg x 8 reps x 1 set')
  })

  it('describes a cardio entry in the profile\'s distance unit', () => {
    const entry: Entry = { ...base, type: 'cardio', distanceKm: 5, durationMin: 30, difficulty: 6 }
    expect(describeEntry(entry, metric)).toBe('5 km in 30 min - difficulty setting 6')
    expect(describeEntry(entry, imperial)).toBe('3.11 mi in 30 min - difficulty setting 6')
  })

  it('lists the reps of a body weight entry when the sets were different', () => {
    const entry: Entry = { ...base, type: 'bodyweight', ...fromSetReps([10, 12, 6]) }
    expect(describeEntry(entry, metric)).toBe('10, 12, 6 reps (3 sets, 28 total)')
  })

  it('describes a body weight entry with the total reps, whatever the units', () => {
    const entry: Entry = { ...base, type: 'bodyweight', reps: 10, sets: 3 }
    expect(describeEntry(entry, metric)).toBe('10 reps x 3 sets (30 total)')
    expect(describeEntry(entry, imperial)).toBe('10 reps x 3 sets (30 total)')
  })
})

describe('describeDaysAgo', () => {
  it('uses words for recent days and the date for older ones', () => {
    const today = '2026-03-30' // the clocks changed the day before in the UK
    expect(describeDaysAgo('2026-03-30', today)).toBe('Today')
    expect(describeDaysAgo('2026-03-29', today)).toBe('Yesterday')
    expect(describeDaysAgo('2026-03-17', today)).toBe('13 days ago')
    expect(describeDaysAgo('2026-03-16', today)).toBe('2 weeks ago')
    expect(describeDaysAgo('2026-03-02', today)).toBe(formatDate('2026-03-02'))
    expect(describeDaysAgo('2026-03-31', today)).toBe(formatDate('2026-03-31'))
  })
})
