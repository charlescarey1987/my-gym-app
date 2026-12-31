import { describe, expect, it } from 'vitest'
import {
  bestDate,
  bestEntryIds,
  distanceByDay,
  formatPace,
  heaviestByDay,
  lastWorkout,
  newBests,
  onlyBodyweight,
  onlyCardio,
  onlyWeights,
  daysTrained,
  paceByDay,
  personalBests,
  weekStreak,
  repsByDay,
  round2,
  totalReps,
  volumeByDay,
} from './stats.ts'
import { fromSetReps, fromSets, type BodyweightEntry, type CardioEntry, type Entry, type WeightsEntry } from './types.ts'

let counter = 0
function weights(date: string, weightKg: number, reps: number, sets: number): WeightsEntry {
  return { id: `w${counter++}`, type: 'weights', profileId: 'p', exerciseId: 'e', date, weightKg, reps, sets }
}
function cardio(date: string, distanceKm: number, durationMin: number): CardioEntry {
  return { id: `c${counter++}`, type: 'cardio', profileId: 'p', exerciseId: 'e', date, distanceKm, durationMin, difficulty: 5 }
}

describe('lastWorkout', () => {
  it('has only the latest date, grouped by exercise in the order logged', () => {
    const old = weights('2026-12-01', 50, 5, 3)
    const squat = { ...weights('2026-12-05', 70, 5, 3), exerciseId: 'squat' }
    const run = { ...cardio('2026-12-05', 5, 30), exerciseId: 'run' }
    const squatAgain = { ...weights('2026-12-05', 80, 5, 3), exerciseId: 'squat' }
    expect(lastWorkout([squatAgain, run, squat, old])).toEqual({
      date: '2026-12-05',
      exercises: [[squat, squatAgain], [run]],
    })
  })
  it('is null when nothing is logged', () => {
    expect(lastWorkout([])).toBeNull()
  })
})

describe('body weight sets that differ', () => {
  it('are all added up', () => {
    const entry: BodyweightEntry = { id: 'b', profileId: 'p', exerciseId: 'e', date: '2026-12-05', type: 'bodyweight', ...fromSetReps([10, 12, 6]) }
    expect(totalReps(entry)).toBe(28)
    expect(repsByDay([entry])).toEqual([{ date: '2026-12-05', value: 28 }])
  })
})

describe('weights stats', () => {
  it('uses every set when they differ', () => {
    const entry = { ...weights('2026-12-05', 0, 1, 1), ...fromSets([{ weightKg: 50, reps: 10 }, { weightKg: 60, reps: 8 }]) }
    expect(volumeByDay([entry])).toEqual([{ date: '2026-12-05', value: 980 }])
    expect(heaviestByDay([entry])).toEqual([{ date: '2026-12-05', value: 60 }])
  })
  it('heaviestByDay takes the heaviest weight of each day, oldest day first', () => {
    const entries = [
      weights('2026-12-05', 70, 5, 3),
      weights('2026-12-01', 60, 8, 3),
      weights('2026-12-05', 80, 3, 1),
    ]
    expect(heaviestByDay(entries)).toEqual([
      { date: '2026-12-01', value: 60 },
      { date: '2026-12-05', value: 80 },
    ])
  })

  it('volumeByDay adds up weight x reps x sets for each day', () => {
    const entries = [
      weights('2026-12-01', 60, 8, 3), // 1440
      weights('2026-12-01', 50, 10, 2), // 1000
      weights('2026-12-02', 20, 10, 1), // 200
    ]
    expect(volumeByDay(entries)).toEqual([
      { date: '2026-12-01', value: 2440 },
      { date: '2026-12-02', value: 200 },
    ])
  })

  it('combines different weight exercises on the same day, ignoring cardio and body weight', () => {
    const bench = { ...weights('2026-12-01', 60, 8, 3), exerciseId: 'bench' } // 1440
    const squat = { ...weights('2026-12-01', 100, 5, 5), exerciseId: 'squat' } // 2500
    const later = { ...weights('2026-12-03', 40, 10, 2), exerciseId: 'row' } // 800
    const mixed = [bench, cardio('2026-12-01', 5, 30), squat, later]
    expect(volumeByDay(onlyWeights(mixed))).toEqual([
      { date: '2026-12-01', value: 3940 },
      { date: '2026-12-03', value: 800 },
    ])
  })

  it('a bodyweight exercise (0 kg) has 0 volume rather than an error', () => {
    expect(volumeByDay([weights('2026-12-01', 0, 10, 3)])).toEqual([{ date: '2026-12-01', value: 0 }])
  })
})

describe('cardio stats', () => {
  it('distanceByDay adds up distance per day', () => {
    const entries = [cardio('2026-12-01', 5, 30), cardio('2026-12-01', 2.5, 15), cardio('2026-12-03', 10, 60)]
    expect(distanceByDay(entries)).toEqual([
      { date: '2026-12-01', value: 7.5 },
      { date: '2026-12-03', value: 10 },
    ])
  })

  it('paceByDay is minutes per km', () => {
    expect(paceByDay([cardio('2026-12-01', 5, 30)])).toEqual([{ date: '2026-12-01', value: 6 }])
  })

  it('paceByDay for several sessions in a day uses total time / total distance', () => {
    // 30 min for 5 km, then 25 min for 5 km -> 55 min / 10 km = 5.5
    const result = paceByDay([cardio('2026-12-01', 5, 30), cardio('2026-12-01', 5, 25)])
    expect(result).toEqual([{ date: '2026-12-01', value: 5.5 }])
  })
})

function bodyweight(date: string, reps: number, sets: number): BodyweightEntry {
  return { id: `b${counter++}`, type: 'bodyweight', profileId: 'p', exerciseId: 'e', date, reps, sets }
}

describe('body weight stats', () => {
  it('totalReps is reps x sets', () => {
    expect(totalReps(bodyweight('2026-12-01', 10, 3))).toBe(30)
  })

  it('repsByDay adds up the total reps of every entry on a day, oldest day first', () => {
    const entries = [
      bodyweight('2026-12-05', 8, 4), // 32
      bodyweight('2026-12-01', 10, 3), // 30
      bodyweight('2026-12-05', 20, 1), // 20 -> 52 that day
    ]
    expect(repsByDay(entries)).toEqual([
      { date: '2026-12-01', value: 30 },
      { date: '2026-12-05', value: 52 },
    ])
  })

  it('onlyBodyweight picks out just the body weight entries', () => {
    const mixed = [weights('2026-12-01', 60, 8, 3), bodyweight('2026-12-01', 10, 3), cardio('2026-12-01', 5, 30)]
    expect(onlyBodyweight(mixed)).toHaveLength(1)
    expect(onlyBodyweight(mixed)[0].type).toBe('bodyweight')
  })

  it('personal best is the most reps in a single session, first reached on its date', () => {
    const entry = (date: string, reps: number, sets: number) => ({ ...bodyweight(date, reps, sets), exerciseId: 'pushups' })
    const [best] = personalBests([
      entry('2026-12-01', 10, 3), // 30
      entry('2026-12-03', 15, 3), // 45
      entry('2026-12-04', 9, 5), // 45: ties, so the date stays 12-03
      entry('2026-12-02', 20, 1), // 20
    ])
    expect(best).toEqual({ type: 'bodyweight', exerciseId: 'pushups', mostReps: 45, mostRepsDate: '2026-12-03' })
  })

  it('a day trained with body weight exercises counts in daysTrained', () => {
    expect(daysTrained([bodyweight('2026-12-01', 10, 3), bodyweight('2026-12-02', 10, 3)])).toBe(2)
  })
})

describe('onlyCardio / onlyWeights', () => {
  it('split a mixed list by type', () => {
    const mixed = [weights('2026-12-01', 60, 8, 3), cardio('2026-12-01', 5, 30)]
    expect(onlyCardio(mixed)).toHaveLength(1)
    expect(onlyCardio(mixed)[0].type).toBe('cardio')
    expect(onlyWeights(mixed)).toHaveLength(1)
    expect(onlyWeights(mixed)[0].type).toBe('weights')
  })
})

describe('personalBests', () => {
  it('bestDate is the later of the longest and the fastest for cardio', () => {
    const cardio = { type: 'cardio' as const, exerciseId: 'x', longestKm: 5, longestDate: '2026-12-01', fastestPace: 5, fastestDate: '2026-12-09' }
    expect(bestDate(cardio)).toBe('2026-12-09')
    expect(bestDate({ ...cardio, longestDate: '2026-12-20' })).toBe('2026-12-20')
    expect(bestDate({ type: 'weights', exerciseId: 'x', heaviestKg: 50, heaviestDate: '2026-11-30' })).toBe('2026-11-30')
  })

  function withExercise<T extends WeightsEntry | CardioEntry>(entry: T, exerciseId: string): T {
    return { ...entry, exerciseId }
  }

  it('finds the heaviest weight and the date it was first lifted', () => {
    const [best] = personalBests([
      withExercise(weights('2026-12-01', 60, 8, 3), 'bench'),
      withExercise(weights('2026-12-05', 80, 3, 1), 'bench'),
      withExercise(weights('2026-12-09', 80, 5, 1), 'bench'), // ties the record: date stays 12-05
      withExercise(weights('2026-12-03', 70, 5, 3), 'bench'),
    ])
    expect(best).toEqual({ type: 'weights', exerciseId: 'bench', heaviestKg: 80, heaviestDate: '2026-12-05' })
  })

  it('finds the longest distance and the fastest pace, which can be different days', () => {
    const [best] = personalBests([
      withExercise(cardio('2026-12-01', 10, 70), 'run'), // 7:00 /km, longest
      withExercise(cardio('2026-12-02', 5, 25), 'run'), // 5:00 /km, fastest
      withExercise(cardio('2026-12-03', 5, 30), 'run'), // 6:00 /km
    ])
    expect(best).toEqual({
      type: 'cardio',
      exerciseId: 'run',
      longestKm: 10,
      longestDate: '2026-12-01',
      fastestPace: 5,
      fastestDate: '2026-12-02',
    })
  })

  it('gives one result per exercise', () => {
    const bests = personalBests([
      withExercise(weights('2026-12-01', 60, 8, 3), 'bench'),
      withExercise(weights('2026-12-01', 100, 5, 3), 'squat'),
      withExercise(cardio('2026-12-01', 5, 30), 'run'),
    ])
    expect(bests.map((b) => b.exerciseId).sort()).toEqual(['bench', 'run', 'squat'])
  })

  it('returns nothing for no entries', () => {
    expect(personalBests([])).toEqual([])
  })
})

describe('daysTrained', () => {
  const entries = [
    weights('2026-12-01', 60, 8, 3),
    cardio('2026-12-01', 5, 30), // same day: counts once
    weights('2026-12-10', 60, 8, 3),
    weights('2026-12-15', 60, 8, 3),
  ]

  it('counts different days, not entries', () => {
    expect(daysTrained(entries)).toBe(3)
  })

  it('only counts days on or after the cutoff', () => {
    expect(daysTrained(entries, '2026-12-10')).toBe(2)
    expect(daysTrained(entries, '2026-12-16')).toBe(0)
  })
})

describe('formatPace', () => {
  it('shows minutes:seconds', () => {
    expect(formatPace(5.5)).toBe('5:30')
    expect(formatPace(6)).toBe('6:00')
    expect(formatPace(4.25)).toBe('4:15')
  })

  it('pads seconds with a leading zero', () => {
    expect(formatPace(5 + 5 / 60)).toBe('5:05')
  })

  it('rolls 59.6 seconds up to the next minute instead of showing 4:60', () => {
    expect(formatPace(4 + 59.6 / 60)).toBe('5:00')
  })
})

describe('round2', () => {
  it('rounds to at most two decimals', () => {
    expect(round2(3.14159)).toBe(3.14)
    expect(round2(7)).toBe(7)
    expect(round2(12.5)).toBe(12.5)
    expect(round2(0.1 + 0.2)).toBe(0.3)
  })
})

describe('weekStreak', () => {
  const today = new Date(2026, 11, 30) // a Wednesday
  const on = (...dates: string[]): Entry[] =>
    dates.map((date) => ({ id: date, profileId: 'p', exerciseId: 'e', date, type: 'bodyweight', reps: 10, sets: 3 }))

  it('is 0 with no workouts, or none this week or last', () => {
    expect(weekStreak([], today)).toBe(0)
    expect(weekStreak(on('2026-12-20'), today)).toBe(0)
  })

  it('counts weeks in a row, however many workouts each one has', () => {
    expect(weekStreak(on('2026-12-28', '2026-12-27', '2026-12-22', '2026-12-14'), today)).toBe(3)
  })

  it('is not broken by a week that has no workout yet', () => {
    expect(weekStreak(on('2026-12-21', '2026-12-20'), today)).toBe(2)
  })

  it('stops at a missed week', () => {
    expect(weekStreak(on('2026-12-29', '2026-12-15'), today)).toBe(1)
  })
})

describe('newBests', () => {
  const base = { id: 'x', profileId: 'p', date: '2026-12-20' }
  const lift = (weightKg: number): Entry => ({ ...base, exerciseId: 'bench', type: 'weights', weightKg, reps: 8, sets: 3 })
  const run = (distanceKm: number, durationMin: number): Entry => ({ ...base, exerciseId: 'run', type: 'cardio', distanceKm, durationMin, difficulty: 1 })
  const push = (reps: number): Entry => ({ ...base, exerciseId: 'push', type: 'bodyweight', reps, sets: 3 })

  it('reports a beaten best with the old one', () => {
    expect(newBests([lift(60), lift(80)], [lift(82.5)])).toEqual([{ exerciseId: 'bench', kind: 'heaviest', value: 82.5, previous: 80 }])
    expect(newBests([push(10)], [push(12)])).toEqual([{ exerciseId: 'push', kind: 'reps', value: 36, previous: 30 }])
  })

  it('does not count equalling a best, or a first time', () => {
    expect(newBests([lift(80)], [lift(80)])).toEqual([])
    expect(newBests([], [lift(80), run(5, 30)])).toEqual([])
  })

  it('checks distance and pace separately for cardio', () => {
    expect(newBests([run(5, 30)], [run(4, 20)]).map((b) => b.kind)).toEqual(['fastest'])
    expect(newBests([run(5, 30)], [run(10, 50)]).map((b) => b.kind)).toEqual(['longest', 'fastest'])
  })
})

describe('bestEntryIds', () => {
  it('marks each entry that beat what came before it, but not the first or an equal one', () => {
    const lifts = [60, 70, 70, 65, 80].map((kg, i) => weights(`2026-12-0${i + 1}`, kg, 5, 3))
    const newestFirst = [...lifts].reverse()
    expect([...bestEntryIds(newestFirst)]).toEqual([lifts[1].id, lifts[4].id])
  })

  it('keeps exercises apart, and counts a faster pace over a shorter distance', () => {
    const far = { ...cardio('2026-12-01', 10, 60), exerciseId: 'run' }
    const lift = weights('2026-12-02', 50, 5, 3)
    const fast = { ...cardio('2026-12-03', 5, 25), exerciseId: 'run' }
    const slower = { ...cardio('2026-12-04', 8, 44), exerciseId: 'run' }
    expect([...bestEntryIds([slower, fast, lift, far])]).toEqual([fast.id])
  })
})
