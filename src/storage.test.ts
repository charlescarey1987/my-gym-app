import { beforeEach, describe, expect, it, vi } from 'vitest'
import { parseBackup } from './backup.ts'
import {
  addEntry,
  addExercise,
  addProfile,
  addTemplate,
  addTestResult,
  clearDrafts,
  deleteAllExerciseData,
  deleteEntry,
  deleteExercise,
  deleteProfile,
  deleteTemplate,
  getActiveProfileId,
  getAllData,
  getDraft,
  getEntries,
  getExercises,
  getPendingChanges,
  getProfiles,
  getRestSeconds,
  getTemplates,
  getTestResults,
  getUnfinishedTemplate,
  renameExercise,
  replaceAllData,
  setActiveProfileId,
  setDraft,
  setProfileUnits,
  setRestSeconds,
  updateEntry,
  updateProfile,
  updateTemplate,
} from './storage.ts'
import type { Entry } from './types.ts'

// The tests run in Node, which has no browser localStorage, so we give
// storage.ts a simple in-memory stand-in. It can also be told to "run out of
// space" on one key, to test that a failed restore rolls back.
let data: Map<string, string>
let failOnKey: string | null

beforeEach(() => {
  data = new Map()
  failOnKey = null
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => {
      if (key === failOnKey) throw new Error('QuotaExceededError')
      data.set(key, value)
    },
    removeItem: (key: string) => {
      data.delete(key)
    },
  })
})

function logWeights(profileId: string, exerciseId: string, date: string, weightKg = 60) {
  return addEntry({ type: 'weights', profileId, exerciseId, date, weightKg, reps: 8, sets: 3 })
}

describe('exercises', () => {
  it('creates the nine starter exercises on first use, and keeps the same ones afterwards', () => {
    const first = getExercises()
    expect(first.map((e) => e.name).sort()).toEqual([
      'Bench Press', 'Cycling', 'Deadlift', 'Pull-ups', 'Push-ups', 'Rowing', 'Running', 'Sit-ups', 'Squat',
    ])
    expect(first.filter((e) => e.type === 'cardio')).toHaveLength(3)
    expect(first.filter((e) => e.type === 'weights')).toHaveLength(3)
    expect(first.filter((e) => e.type === 'bodyweight')).toHaveLength(3)
    expect(first.every((e) => !e.isCustom)).toBe(true)
    expect(getExercises()).toEqual(first) // same ids, not re-created
  })

  it('addExercise adds a custom exercise and trims the name', () => {
    const swim = addExercise('  Swimming  ', 'cardio')
    expect(swim).toMatchObject({ name: 'Swimming', type: 'cardio', isCustom: true })
    expect(getExercises().some((e) => e.id === swim.id)).toBe(true)
  })

  it('renameExercise renames custom and built-in exercises, and a rename sticks', () => {
    const custom = addExercise('Swiming', 'cardio')
    const builtIn = getExercises().find((e) => e.name === 'Running')!
    renameExercise(custom.id, 'Swimming')
    renameExercise(builtIn.id, 'Jogging')
    const names = getExercises().map((e) => e.name)
    expect(names).toContain('Swimming')
    expect(names).toContain('Jogging')
    expect(names).not.toContain('Running') // the starter is not re-added
    expect(getExercises()).toHaveLength(10)
  })

  it('deleteExercise removes a built-in exercise, its entries and its place in templates, for good', () => {
    const profile = addProfile('Sam', '#4f8cff')
    const running = getExercises().find((e) => e.name === 'Running')!
    const squat = getExercises().find((e) => e.name === 'Squat')!
    logWeights(profile.id, squat.id, '2026-12-01')
    addEntry({ type: 'cardio', profileId: profile.id, exerciseId: running.id, date: '2026-12-01', distanceKm: 5, durationMin: 30, difficulty: 5 })
    addTemplate(profile.id, 'Mixed', [running.id, squat.id])

    deleteExercise(running.id)

    expect(getExercises()).toHaveLength(8)
    expect(getExercises().some((e) => e.name === 'Running')).toBe(false) // does not come back
    expect(getEntries(profile.id).map((e) => e.exerciseId)).toEqual([squat.id])
    expect(getTemplates(profile.id)[0].exerciseIds).toEqual([squat.id])
  })

  it('deleting every exercise leaves an empty list', () => {
    for (const e of getExercises()) deleteExercise(e.id)
    expect(getExercises()).toEqual([])
  })
  it("adds the new built-in body weight exercises to data saved before that type existed", () => {
    // What an older version saved: only the original six built-ins, plus one custom exercise.
    const old = [
      { id: 'a', name: 'Running', type: 'cardio', isCustom: false },
      { id: 'b', name: 'Bench Press', type: 'weights', isCustom: false },
      { id: 'c', name: 'Swimming', type: 'cardio', isCustom: true },
    ]
    data.set('gym.exercises', JSON.stringify(old))

    const exercises = getExercises()

    expect(exercises.slice(0, 3)).toEqual(old) // existing exercises (and their ids) are untouched
    const added = exercises.slice(3)
    expect(added.every((e) => !e.isCustom)).toBe(true)
    expect(added.filter((e) => e.type === 'bodyweight').map((e) => e.name).sort()).toEqual(['Pull-ups', 'Push-ups', 'Sit-ups'])
    // The other missing starters (Cycling, Rowing, Squat, Deadlift) are filled in too, with no duplicates.
    expect(exercises.map((e) => e.name).filter((n) => n === 'Running')).toHaveLength(1)
    expect(exercises).toHaveLength(10)
  })

  it('does not add the starters again once they are saved', () => {
    const first = getExercises()
    expect(getExercises()).toEqual(first)
    expect(JSON.parse(data.get('gym.exercises')!)).toHaveLength(9)
  })

  it('treats a custom exercise with a starter name as different from the built-in', () => {
    // A custom "Push-ups" does not stop the built-in one from being added.
    data.set('gym.exercises', JSON.stringify([{ id: 'x', name: 'Push-ups', type: 'bodyweight', isCustom: true }]))
    const pushups = getExercises().filter((e) => e.name === 'Push-ups')
    expect(pushups).toHaveLength(2)
    expect(pushups.filter((e) => e.isCustom)).toHaveLength(1)
  })

  it('deleteExercise removes a custom exercise and the entries logged with it', () => {
    const profile = addProfile('Sam', '#4f8cff')
    const custom = addExercise('Hip Thrust', 'weights')
    const squat = getExercises().find((e) => e.name === 'Squat')!
    logWeights(profile.id, custom.id, '2026-12-01')
    logWeights(profile.id, squat.id, '2026-12-01')

    deleteExercise(custom.id)

    expect(getExercises().some((e) => e.id === custom.id)).toBe(false)
    expect(getEntries(profile.id).map((e) => e.exerciseId)).toEqual([squat.id])
  })
})

describe('profiles', () => {
  it('addProfile saves a trimmed name and colour', () => {
    const profile = addProfile('  Alex ', '#ff6b6b')
    expect(profile).toMatchObject({ name: 'Alex', colour: '#ff6b6b' })
    expect(getProfiles()).toEqual([profile])
  })

  const PHOTO = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQ'

  it('addProfile keeps a valid picture and ignores an invalid one', () => {
    expect(addProfile('Sam', '#4f8cff', PHOTO).photo).toBe(PHOTO)
    const bad = addProfile('Alex', '#ff6b6b', 'https://example.com/x.jpg')
    expect(bad.photo).toBeUndefined()
    expect('photo' in bad).toBe(false)
  })

  it('updateProfile changes the name (trimmed) and leaves everything else alone', () => {
    const sam = addProfile('Sam', '#4f8cff', PHOTO)
    const alex = addProfile('Alex', '#ff6b6b')
    updateProfile(sam.id, { name: '  Samantha ' })
    expect(getProfiles()).toEqual([{ ...sam, name: 'Samantha' }, alex])
  })

  it('updateProfile ignores an empty or too-long name', () => {
    const sam = addProfile('Sam', '#4f8cff')
    updateProfile(sam.id, { name: '   ' })
    updateProfile(sam.id, { name: 'x'.repeat(31) })
    expect(getProfiles()[0].name).toBe('Sam')
  })

  it('updateProfile sets, replaces and removes the picture', () => {
    const sam = addProfile('Sam', '#4f8cff')
    updateProfile(sam.id, { photo: PHOTO })
    expect(getProfiles()[0].photo).toBe(PHOTO)
    updateProfile(sam.id, { name: 'Sammy' }) // leaving photo out keeps it
    expect(getProfiles()[0].photo).toBe(PHOTO)
    updateProfile(sam.id, { photo: 'not a picture' }) // invalid is ignored
    expect(getProfiles()[0].photo).toBe(PHOTO)
    updateProfile(sam.id, { photo: null })
    expect('photo' in getProfiles()[0]).toBe(false)
  })

  it('a profile picture survives export and import', () => {
    const sam = addProfile('Sam', '#4f8cff', PHOTO)
    const parsed = parseBackup(JSON.stringify(getAllData()))
    expect(typeof parsed).toBe('object')
    if (typeof parsed === 'string') return
    expect(parsed.profiles[0]).toEqual(sam)
  })

  it('remembers the active profile', () => {
    const profile = addProfile('Sam', '#4f8cff')
    expect(getActiveProfileId()).toBeNull()
    setActiveProfileId(profile.id)
    expect(getActiveProfileId()).toBe(profile.id)
    setActiveProfileId(null)
    expect(getActiveProfileId()).toBeNull()
  })

  it('deleteProfile removes that profile and only their entries', () => {
    const sam = addProfile('Sam', '#4f8cff')
    const alex = addProfile('Alex', '#ff6b6b')
    const squat = getExercises().find((e) => e.name === 'Squat')!
    logWeights(sam.id, squat.id, '2026-12-01')
    logWeights(alex.id, squat.id, '2026-12-01')

    setActiveProfileId(sam.id)
    deleteProfile(sam.id)

    expect(getProfiles().map((p) => p.name)).toEqual(['Alex'])
    expect(getEntries(sam.id)).toHaveLength(0)
    expect(getEntries(alex.id)).toHaveLength(1)
    expect(getActiveProfileId()).toBeNull()
  })
})

describe('templates', () => {
  function ids(...names: string[]): string[] {
    const all = getExercises()
    return names.map((n) => all.find((e) => e.name === n)!.id)
  }

  it('saves a template with its exercises in order, trimmed name', () => {
    const sam = addProfile('Sam', '#4f8cff')
    const t = addTemplate(sam.id, '  Push day ', ids('Squat', 'Bench Press'))
    expect(t).toMatchObject({ name: 'Push day', profileId: sam.id })
    expect(getTemplates(sam.id)).toEqual([t])
    expect(getTemplates(sam.id)[0].exerciseIds).toEqual(ids('Squat', 'Bench Press'))
  })

  it("each profile only sees their own templates", () => {
    const sam = addProfile('Sam', '#4f8cff')
    const alex = addProfile('Alex', '#ff6b6b')
    addTemplate(sam.id, 'Push day', ids('Bench Press'))
    expect(getTemplates(alex.id)).toEqual([])
  })

  it('updateTemplate changes the name and exercises of just that template', () => {
    const sam = addProfile('Sam', '#4f8cff')
    const a = addTemplate(sam.id, 'Push day', ids('Bench Press'))
    const b = addTemplate(sam.id, 'Leg day', ids('Squat'))
    updateTemplate(a.id, 'Upper', ids('Bench Press', 'Deadlift'))
    const saved = getTemplates(sam.id)
    expect(saved.find((t) => t.id === a.id)).toMatchObject({ name: 'Upper', exerciseIds: ids('Bench Press', 'Deadlift') })
    expect(saved.find((t) => t.id === b.id)).toEqual(b)
  })

  it('deleteTemplate removes just that template', () => {
    const sam = addProfile('Sam', '#4f8cff')
    const a = addTemplate(sam.id, 'Push day', ids('Bench Press'))
    const b = addTemplate(sam.id, 'Leg day', ids('Squat'))
    deleteTemplate(a.id)
    expect(getTemplates(sam.id)).toEqual([b])
  })

  it('deleting a profile deletes their templates only', () => {
    const sam = addProfile('Sam', '#4f8cff')
    const alex = addProfile('Alex', '#ff6b6b')
    addTemplate(sam.id, 'Push day', ids('Bench Press'))
    const keep = addTemplate(alex.id, 'Legs', ids('Squat'))
    deleteProfile(sam.id)
    expect(getTemplates(sam.id)).toEqual([])
    expect(getTemplates(alex.id)).toEqual([keep])
  })

  it('deleting a custom exercise removes it from templates, and drops templates left empty', () => {
    const sam = addProfile('Sam', '#4f8cff')
    const thrust = addExercise('Hip Thrust', 'weights')
    const mixed = addTemplate(sam.id, 'Glutes', [...ids('Squat'), thrust.id])
    const onlyThrust = addTemplate(sam.id, 'Thrusts', [thrust.id])

    deleteExercise(thrust.id)

    const saved = getTemplates(sam.id)
    expect(saved.find((t) => t.id === mixed.id)?.exerciseIds).toEqual(ids('Squat'))
    expect(saved.some((t) => t.id === onlyThrust.id)).toBe(false)
  })

  it('keeps templates through export and restore', () => {
    const sam = addProfile('Sam', '#4f8cff')
    const t = addTemplate(sam.id, 'Push day', ids('Bench Press', 'Squat'))
    const parsed = parseBackup(JSON.stringify(getAllData()))
    expect(typeof parsed).toBe('object')
    if (typeof parsed !== 'string') {
      deleteTemplate(t.id)
      replaceAllData(parsed)
      expect(getTemplates(sam.id)).toEqual([t])
    }
  })
})

describe('unit preferences', () => {
  it('saves units for one profile without touching another', () => {
    const sam = addProfile('Sam', '#4f8cff')
    const alex = addProfile('Alex', '#ff6b6b')
    setProfileUnits(sam.id, { weight: 'lb', distance: 'mi' })

    const [savedSam, savedAlex] = getProfiles()
    expect(savedSam).toMatchObject({ name: 'Sam', weightUnit: 'lb', distanceUnit: 'mi' })
    expect(savedAlex).toEqual(alex) // no unit fields, so it still means kg / km
  })

  it('does not change any logged workout', () => {
    const sam = addProfile('Sam', '#4f8cff')
    const squat = getExercises().find((e) => e.name === 'Squat')!
    logWeights(sam.id, squat.id, '2026-12-01', 100)
    setProfileUnits(sam.id, { weight: 'lb', distance: 'mi' })
    const [entry] = getEntries(sam.id)
    expect(entry.type === 'weights' && entry.weightKg).toBe(100)
  })

  it('keeps units through export and restore', () => {
    const sam = addProfile('Sam', '#4f8cff')
    setProfileUnits(sam.id, { weight: 'lb', distance: 'km' })
    const parsed = parseBackup(JSON.stringify(getAllData()))
    expect(typeof parsed).toBe('object')
    if (typeof parsed !== 'string') {
      replaceAllData(parsed)
      expect(getProfiles()[0]).toMatchObject({ weightUnit: 'lb', distanceUnit: 'km' })
    }
  })
})

describe('entries', () => {
  it('getEntries returns only that profile\'s entries, newest date first', () => {
    const sam = addProfile('Sam', '#4f8cff')
    const alex = addProfile('Alex', '#ff6b6b')
    const squat = getExercises().find((e) => e.name === 'Squat')!
    logWeights(sam.id, squat.id, '2026-12-01')
    logWeights(sam.id, squat.id, '2026-12-10')
    logWeights(sam.id, squat.id, '2026-12-05')
    logWeights(alex.id, squat.id, '2026-12-20')

    expect(getEntries(sam.id).map((e) => e.date)).toEqual(['2026-12-10', '2026-12-05', '2026-12-01'])
  })

  it('on the same date, the entry saved last comes first', () => {
    const sam = addProfile('Sam', '#4f8cff')
    const squat = getExercises().find((e) => e.name === 'Squat')!
    logWeights(sam.id, squat.id, '2026-12-01', 50)
    logWeights(sam.id, squat.id, '2026-12-01', 60)
    const weights = getEntries(sam.id).map((e) => (e.type === 'weights' ? e.weightKg : 0))
    expect(weights).toEqual([60, 50])
  })

  it('keeps an entry\'s notes through save, export and restore', () => {
    const sam = addProfile('Sam', '#4f8cff')
    const squat = getExercises().find((e) => e.name === 'Squat')!
    addEntry({ type: 'weights', profileId: sam.id, exerciseId: squat.id, date: '2026-12-01', weightKg: 100, reps: 5, sets: 5, notes: 'new PB, belt on' })
    logWeights(sam.id, squat.id, '2026-12-02') // no note

    expect(getEntries(sam.id).map((e) => e.notes)).toEqual([undefined, 'new PB, belt on'])

    const parsed = parseBackup(JSON.stringify(getAllData()))
    expect(typeof parsed).toBe('object')
    if (typeof parsed !== 'string') {
      replaceAllData(parsed)
      expect(getEntries(sam.id).map((e) => e.notes)).toEqual([undefined, 'new PB, belt on'])
    }
  })

  describe('updateEntry', () => {
    function setUp() {
      const sam = addProfile('Sam', '#4f8cff')
      const squat = getExercises().find((e) => e.name === 'Squat')!
      const entry = addEntry({ type: 'weights', profileId: sam.id, exerciseId: squat.id, date: '2026-12-01', weightKg: 60, reps: 8, sets: 3, notes: 'first go' })
      return { sam, squat, entry }
    }

    it('replaces the entry with the edited version', () => {
      const { sam, entry } = setUp()
      updateEntry({ ...entry, weightKg: 65, reps: 6, date: '2026-12-02' } as Entry)
      const [saved] = getEntries(sam.id)
      expect(saved).toMatchObject({ id: entry.id, weightKg: 65, reps: 6, sets: 3, date: '2026-12-02', notes: 'first go' })
    })

    it('can remove a note', () => {
      const { sam, entry } = setUp()
      const edited = { ...entry } as Entry
      delete edited.notes
      updateEntry(edited)
      expect('notes' in getEntries(sam.id)[0]).toBe(false)
    })

    it('only changes that entry', () => {
      const { sam, squat, entry } = setUp()
      const other = logWeights(sam.id, squat.id, '2026-12-05', 100)
      updateEntry({ ...entry, weightKg: 65 } as Entry)
      expect(getEntries(sam.id).find((e) => e.id === other.id)).toEqual(other)
      expect(getEntries(sam.id)).toHaveLength(2)
    })

    it('ignores an edit that tries to move the entry to another profile, exercise or type', () => {
      const { sam, entry } = setUp()
      const alex = addProfile('Alex', '#ff6b6b')
      const bench = getExercises().find((e) => e.name === 'Bench Press')!
      updateEntry({ ...entry, profileId: alex.id } as Entry)
      updateEntry({ ...entry, exerciseId: bench.id } as Entry)
      updateEntry({ id: entry.id, type: 'cardio', profileId: sam.id, exerciseId: entry.exerciseId, date: '2026-12-01', distanceKm: 5, durationMin: 30, difficulty: 5 })
      expect(getEntries(sam.id)).toEqual([entry])
      expect(getEntries(alex.id)).toEqual([])
    })

    it('does nothing for an unknown id', () => {
      const { sam, entry } = setUp()
      updateEntry({ ...entry, id: 'nope', weightKg: 1 } as Entry)
      expect(getEntries(sam.id)).toEqual([entry])
    })
  })

  it('saves body weight entries and keeps them through export and restore', () => {
    const sam = addProfile('Sam', '#4f8cff')
    const pushups = getExercises().find((e) => e.name === 'Push-ups')!
    addEntry({ type: 'bodyweight', profileId: sam.id, exerciseId: pushups.id, date: '2026-12-01', reps: 12, sets: 3, notes: 'strict form' })

    const parsed = parseBackup(JSON.stringify(getAllData()))
    expect(typeof parsed).toBe('object')
    if (typeof parsed !== 'string') {
      replaceAllData(parsed)
      expect(getEntries(sam.id)).toMatchObject([{ type: 'bodyweight', reps: 12, sets: 3, notes: 'strict form' }])
    }
  })

  it('deleteEntry removes just that entry', () => {
    const sam = addProfile('Sam', '#4f8cff')
    const squat = getExercises().find((e) => e.name === 'Squat')!
    const keep = logWeights(sam.id, squat.id, '2026-12-01')
    const remove = logWeights(sam.id, squat.id, '2026-12-02')
    deleteEntry(remove.id)
    expect(getEntries(sam.id).map((e) => e.id)).toEqual([keep.id])
  })

  it('deleteAllExerciseData removes only that profile\'s workouts, and queues them to be deleted online', () => {
    const sam = addProfile('Sam', '#4f8cff')
    const alex = addProfile('Alex', '#ff6b6b')
    const squat = getExercises().find((e) => e.name === 'Squat')!
    const gone = [logWeights(sam.id, squat.id, '2026-12-01'), logWeights(sam.id, squat.id, '2026-12-02')]
    const keep = logWeights(alex.id, squat.id, '2026-12-01')
    const plan = addTemplate(sam.id, 'Legs', [squat.id])
    const exercises = getExercises()

    const result = addTestResult(sam.id, 'grip', '2026-12-01', 50)
    const alexResult = addTestResult(alex.id, 'grip', '2026-12-01', 40)

    deleteAllExerciseData(sam.id)

    expect(getTestResults(sam.id)).toEqual([])
    expect(getTestResults(alex.id)).toEqual([alexResult])
    expect(getPendingChanges()).toContainEqual(expect.objectContaining({ table: 'test_results', id: result.id, op: 'delete' }))
    expect(getEntries(sam.id)).toEqual([])
    expect(getEntries(alex.id)).toEqual([keep])
    expect(getProfiles()).toEqual([sam, alex])
    expect(getTemplates(sam.id)).toEqual([plan])
    expect(getExercises()).toEqual(exercises)
    const deleted = getPendingChanges().filter((c) => c.table === 'entries' && c.op === 'delete')
    expect(deleted.map((c) => c.id).sort()).toEqual(gone.map((e) => e.id).sort())
  })
})

describe('rest timer setting', () => {
  it('defaults to 90 seconds and remembers a change', () => {
    expect(getRestSeconds()).toBe(90)
    setRestSeconds(120)
    expect(getRestSeconds()).toBe(120)
  })

  it('ignores values that make no sense', () => {
    setRestSeconds(120)
    setRestSeconds(0)
    setRestSeconds(-30)
    setRestSeconds(2.5)
    setRestSeconds(99999)
    expect(getRestSeconds()).toBe(120)
  })

  it('falls back to the default if the saved value is damaged', () => {
    data.set('gym.restSeconds', 'abc')
    expect(getRestSeconds()).toBe(90)
  })
})

describe('damaged saved data', () => {
  it('treats unreadable saved data as empty instead of crashing', () => {
    data.set('gym.profiles', '{not json')
    data.set('gym.entries', '"a string, not a list"')
    expect(getProfiles()).toEqual([])
    expect(getEntries('anyone')).toEqual([])
  })
})

describe('backup and restore', () => {
  function setUpSomeData() {
    const sam = addProfile('Sam', '#4f8cff')
    const squat = getExercises().find((e) => e.name === 'Squat')!
    logWeights(sam.id, squat.id, '2026-12-01')
    return sam
  }

  it("getAllData produces something parseBackup accepts, with nothing lost", () => {
    const sam = setUpSomeData()
    const exported = getAllData()
    const parsed = parseBackup(JSON.stringify(exported))
    expect(typeof parsed).toBe('object')
    if (typeof parsed !== 'string') {
      expect(parsed.profiles).toEqual([sam])
      expect(parsed.entries).toHaveLength(1)
      expect(parsed.exercises).toHaveLength(9)
    }
  })

  it('replaceAllData swaps everything for the backup', () => {
    const sam = setUpSomeData()
    const backup = getAllData()

    deleteProfile(sam.id)
    addProfile('Someone else', '#2ec4b6')
    replaceAllData(backup)

    expect(getProfiles()).toEqual([sam])
    expect(getEntries(sam.id)).toHaveLength(1)
  })

  it('also rolls back if the very last thing (templates) fails to save', () => {
    const sam = setUpSomeData()
    addTemplate(sam.id, 'Push day', [getExercises()[0].id])
    const backup = getAllData()
    addProfile('Extra', '#a77bff')
    const changed = [...data.entries()]

    failOnKey = 'gym.templates'
    expect(() => replaceAllData(backup)).toThrow()
    failOnKey = null

    expect([...data.entries()]).toEqual(changed)
  })

  it('puts the old data back if saving the backup fails part-way', () => {
    const sam = setUpSomeData()
    const backup = getAllData()
    const before = [...data.entries()]

    addProfile('Extra', '#a77bff')
    const changed = [...data.entries()]

    failOnKey = 'gym.entries' // the last of the three to be saved
    expect(() => replaceAllData(backup)).toThrow()
    failOnKey = null

    expect([...data.entries()]).toEqual(changed) // exactly as it was before the attempt
    expect(changed).not.toEqual(before) // (sanity check: the extra profile was really there)
    expect(getProfiles().map((p) => p.name)).toEqual([sam.name, 'Extra'])
  })
})

describe('unsaved template workouts', () => {
  const draft = {
    date: '2026-12-20',
    units: { weight: 'kg' as const, distance: 'km' as const },
    exercises: { squat: { values: ['70', '5', ''], notes: 'tired', skipped: false } },
  }
  it('are remembered per profile and template until cleared', () => {
    setDraft('p1', 't1', draft)
    expect(getDraft('p1', 't1')).toEqual(draft)
    expect(getDraft('p2', 't1')).toBeNull()
    expect(getDraft('p1', 't2')).toBeNull()
    setDraft('p1', 't1', null)
    expect(getDraft('p1', 't1')).toBeNull()
  })
  it('getUnfinishedTemplate finds the latest one that still exists, for that profile only', () => {
    const me = addProfile('Sam', '#4f8cff')
    const other = addProfile('Alex', '#ff6b6b')
    const exercise = getExercises()[0].id
    addTemplate(me.id, 'Push day', [exercise])
    addTemplate(me.id, 'Leg day', [exercise])
    const [push, legs] = getTemplates(me.id)
    expect(getUnfinishedTemplate(me.id)).toBeNull()
    setDraft(me.id, push.id, draft)
    setDraft(me.id, legs.id, draft)
    expect(getUnfinishedTemplate(me.id)?.id).toBe(legs.id)
    setDraft(me.id, push.id, draft) // typed in again
    expect(getUnfinishedTemplate(me.id)?.id).toBe(push.id)
    expect(getUnfinishedTemplate(other.id)).toBeNull()
    deleteTemplate(push.id)
    expect(getUnfinishedTemplate(me.id)?.id).toBe(legs.id)
    setDraft(me.id, legs.id, null) // saved
    expect(getUnfinishedTemplate(me.id)).toBeNull()
  })
  it('are all forgotten on sign-out, and damaged data is ignored', () => {
    setDraft('p1', 't1', draft)
    clearDrafts()
    expect(getDraft('p1', 't1')).toBeNull()
    data.set('gym.workoutDrafts', '{oops')
    expect(getDraft('p1', 't1')).toBeNull()
  })
})

describe('physical test results', () => {
  it('are kept per profile, newest first, go with a deleted profile and survive a backup', () => {
    const sam = addProfile('Sam', '#4f8cff')
    const alex = addProfile('Alex', '#ff6b6b')
    const old = addTestResult(sam.id, 'grip', '2026-12-01', 48.5)
    const first = addTestResult(sam.id, 'situps-2min', '2026-12-31', 40)
    const second = addTestResult(sam.id, 'situps-2min', '2026-12-31', 45)
    const other = addTestResult(alex.id, 'grip', '2026-12-31', 40)
    expect(getTestResults(sam.id)).toEqual([second, first, old])

    const backup = parseBackup(JSON.stringify(getAllData()))
    if (typeof backup === 'string') throw new Error(backup)
    deleteProfile(sam.id)
    expect(getTestResults(sam.id)).toEqual([])
    expect(getTestResults(alex.id)).toEqual([other])
    replaceAllData(backup)
    expect(getTestResults(sam.id)).toEqual([second, first, old])
  })

  it('an older backup without them is fine, a damaged one is refused', () => {
    const sam = addProfile('Sam', '#4f8cff')
    addTestResult(sam.id, 'grip', '2026-12-01', 48.5)
    const { testResults, ...older } = getAllData()
    expect(parseBackup(JSON.stringify(older))).toMatchObject({ testResults: [] })
    for (const bad of [{ test: 'juggling' }, { value: -1 }, { date: '2026-13-01' }, { profileId: 'nobody' }]) {
      expect(typeof parseBackup(JSON.stringify({ ...older, testResults: [{ ...testResults[0], ...bad }] }))).toBe('string')
    }
  })
})
