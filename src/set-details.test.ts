import { describe, expect, it } from 'vitest'
import { fromRemote, toRemote } from './remote.ts'
import { fromSetReps, fromSets, toSetReps, toSets, type BodyweightEntry, type WeightsEntry, type WeightsSet } from './types.ts'

const base = { id: 'x', profileId: 'p', exerciseId: 'e', date: '2026-12-20', type: 'weights' as const }
const set = (weightKg: number, reps: number): WeightsSet => ({ weightKg, reps })
const same = [set(60, 8), set(60, 8)]
const mixed = [set(60, 10), set(80, 6), set(70, 8)]

describe('separate sets', () => {
  it('are only listed when they differ, and read back the same', () => {
    expect(fromSets(same)).toEqual({ weightKg: 60, reps: 8, sets: 2 })
    expect(fromSets(mixed)).toEqual({ weightKg: 80, reps: 6, sets: 3, setDetails: mixed })
    for (const list of [[set(0, 5)], same, mixed]) expect(toSets(fromSets(list))).toEqual(list)
  })
  it('sync to the online database and back', () => {
    for (const list of [same, mixed]) {
      const entry: WeightsEntry = { ...base, ...fromSets(list) }
      expect(fromRemote('entries', JSON.parse(JSON.stringify(toRemote('entries', entry))))).toEqual(entry)
    }
  })
  it('work for body weight exercises too, with only the reps', () => {
    for (const list of [[5], [8, 8], [8, 10, 6]]) {
      expect(toSetReps(fromSetReps(list))).toEqual(list)
      const entry: BodyweightEntry = { ...base, type: 'bodyweight', ...fromSetReps(list) }
      expect(fromRemote('entries', JSON.parse(JSON.stringify(toRemote('entries', entry))))).toEqual(entry)
    }
  })
  it('are ignored if they no longer fit, or the column is missing', () => {
    const row = toRemote('entries', { ...base, ...fromSets(mixed) })
    expect(fromRemote('entries', { ...row, sets: 4 })).toEqual({ ...base, weightKg: 80, reps: 6, sets: 4 })
    const { set_details: _, ...old } = row
    expect(fromRemote('entries', old)).toEqual({ ...base, weightKg: 80, reps: 6, sets: 3 })
  })
})
