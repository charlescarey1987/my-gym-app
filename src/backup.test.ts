import { describe, expect, it } from 'vitest'
import { parseBackup } from './backup.ts'
import { MAX_NOTES_LENGTH, MAX_TEMPLATE_NAME_LENGTH } from './types.ts'

// A small, valid backup. Each test copies it and breaks one thing.
function validBackup() {
  return {
    app: 'gym-buddy',
    version: 1,
    exportedAt: '2026-12-20T10:00:00.000Z',
    profiles: [{ id: 'p1', name: 'Sam', colour: '#4f8cff' }],
    exercises: [
      { id: 'e1', name: 'Running', type: 'cardio', isCustom: false },
      { id: 'e2', name: 'Bench Press', type: 'weights', isCustom: false },
      { id: 'e3', name: 'Push-ups', type: 'bodyweight', isCustom: false },
    ],
    entries: [
      { id: 'n1', profileId: 'p1', exerciseId: 'e1', date: '2026-12-19', type: 'cardio', distanceKm: 5, durationMin: 30, difficulty: 6 },
      { id: 'n2', profileId: 'p1', exerciseId: 'e2', date: '2026-12-19', type: 'weights', weightKg: 60, reps: 8, sets: 3 },
      { id: 'n3', profileId: 'p1', exerciseId: 'e3', date: '2026-12-19', type: 'bodyweight', reps: 10, sets: 3 },
    ],
    templates: [{ id: 't1', profileId: 'p1', name: 'Push day', exerciseIds: ['e2', 'e1'] }],
    testResults: [{ id: 'r1', profileId: 'p1', test: 'run-1.5mile', date: '2026-12-19', value: 645 }],
  }
}

type Backup = ReturnType<typeof validBackup>

// Applies `change` to a fresh copy and returns what parseBackup says.
function parseChanged(change: (backup: Backup) => void) {
  const backup = validBackup()
  change(backup)
  return parseBackup(JSON.stringify(backup))
}

describe('parseBackup: accepts good files', () => {
  it('accepts a valid backup and returns the same data', () => {
    expect(parseBackup(JSON.stringify(validBackup()))).toEqual(validBackup())
  })

  it('accepts a backup with no data', () => {
    const result = parseChanged((b) => {
      b.profiles = []
      b.entries = []
      b.templates = []
      b.testResults = []
    })
    expect(typeof result).toBe('object')
  })

  it('accepts 0 kg for bodyweight exercises', () => {
    const result = parseChanged((b) => {
      ;(b.entries[1] as { weightKg: number }).weightKg = 0
    })
    expect(typeof result).toBe('object')
  })

  it('drops fields it does not know about', () => {
    const result = parseChanged((b) => {
      ;(b.entries[0] as Record<string, unknown>).junk = 'x'
    })
    expect(typeof result).toBe('object')
    if (typeof result !== 'string') expect('junk' in result.entries[0]).toBe(false)
  })
})

describe('parseBackup: body weight exercises', () => {
  const rejects = (result: unknown): void => expect(typeof result).toBe('string')
  const setEntry = (index: number, key: string, value: unknown) =>
    parseChanged((b) => {
      ;(b.entries[index] as Record<string, unknown>)[key] = value
    })

  it('keeps a body weight entry with only reps and sets', () => {
    const result = parseBackup(JSON.stringify(validBackup()))
    expect(typeof result).toBe('object')
    if (typeof result !== 'string') {
      expect(result.entries[2]).toEqual({ id: 'n3', profileId: 'p1', exerciseId: 'e3', date: '2026-12-19', type: 'bodyweight', reps: 10, sets: 3 })
    }
  })

  it('rejects bad reps or sets', () => {
    rejects(setEntry(2, 'reps', 0))
    rejects(setEntry(2, 'reps', 2.5))
    rejects(setEntry(2, 'reps', '10'))
    rejects(setEntry(2, 'sets', 0))
    rejects(setEntry(2, 'sets', null))
  })

  it('drops a weight field that does not belong on a body weight entry', () => {
    const result = setEntry(2, 'weightKg', 50)
    expect(typeof result).toBe('object')
    if (typeof result !== 'string') expect('weightKg' in result.entries[2]).toBe(false)
  })

  it('rejects entries whose type does not match their exercise', () => {
    rejects(setEntry(2, 'exerciseId', 'e2')) // body weight entry on a weights exercise
    rejects(setEntry(1, 'exerciseId', 'e3')) // weights entry on a body weight exercise
    rejects(setEntry(0, 'exerciseId', 'e3')) // cardio entry on a body weight exercise
  })
})

describe('parseBackup: workout templates', () => {
  const rejects = (result: unknown): void => expect(typeof result).toBe('string')
  const change = (fn: (template: Record<string, unknown>) => void) =>
    parseChanged((b) => fn(b.templates[0] as unknown as Record<string, unknown>))

  it('keeps templates, with their exercises in the saved order', () => {
    const result = parseBackup(JSON.stringify(validBackup()))
    expect(typeof result).toBe('object')
    if (typeof result !== 'string') expect(result.templates[0].exerciseIds).toEqual(['e2', 'e1'])
  })

  it('accepts older backups that have no templates at all', () => {
    const backup: Partial<Backup> = validBackup()
    delete backup.templates
    const result = parseBackup(JSON.stringify(backup))
    expect(typeof result).toBe('object')
    if (typeof result !== 'string') expect(result.templates).toEqual([])
  })

  it('rejects templates that are not a list', () => {
    rejects(parseChanged((b) => { (b as unknown as Record<string, unknown>).templates = 'nope' }))
  })

  it('rejects a bad name', () => {
    rejects(change((t) => { t.name = '  ' }))
    rejects(change((t) => { t.name = 'x'.repeat(MAX_TEMPLATE_NAME_LENGTH + 1) }))
  })

  it('rejects a template for a profile that is not in the backup', () => {
    rejects(change((t) => { t.profileId = 'ghost' }))
  })

  it('rejects empty, unknown or repeated exercises', () => {
    rejects(change((t) => { t.exerciseIds = [] }))
    rejects(change((t) => { t.exerciseIds = ['e1', 'ghost'] }))
    rejects(change((t) => { t.exerciseIds = ['e1', 'e1'] }))
    rejects(change((t) => { t.exerciseIds = 'e1' }))
  })

  it('rejects duplicate template ids', () => {
    rejects(parseChanged((b) => { b.templates.push({ ...b.templates[0] }) }))
  })
})

describe('parseBackup: unit settings', () => {
  function withUnits(weightUnit: unknown, distanceUnit: unknown) {
    return parseChanged((b) => {
      Object.assign(b.profiles[0], { weightUnit, distanceUnit })
    })
  }

  it('keeps valid unit settings', () => {
    const result = withUnits('lb', 'mi')
    expect(typeof result).toBe('object')
    if (typeof result !== 'string') {
      expect(result.profiles[0]).toMatchObject({ weightUnit: 'lb', distanceUnit: 'mi' })
    }
  })

  it('accepts profiles with no unit settings (older backups)', () => {
    const result = parseBackup(JSON.stringify(validBackup()))
    expect(typeof result).toBe('object')
    if (typeof result !== 'string') {
      expect('weightUnit' in result.profiles[0]).toBe(false)
      expect('distanceUnit' in result.profiles[0]).toBe(false)
    }
  })

  it('rejects unknown units', () => {
    expect(typeof withUnits('stone', undefined)).toBe('string')
    expect(typeof withUnits(undefined, 'furlongs')).toBe('string')
    expect(typeof withUnits(5, undefined)).toBe('string')
    expect(typeof withUnits(null, undefined)).toBe('string')
  })
})

describe('parseBackup: notes', () => {
  function withNotes(notes: unknown) {
    return parseChanged((b) => {
      ;(b.entries[0] as Record<string, unknown>).notes = notes
    })
  }

  it('keeps a note, trimmed', () => {
    const result = withNotes('  felt strong  ')
    expect(typeof result).toBe('object')
    if (typeof result !== 'string') expect(result.entries[0].notes).toBe('felt strong')
  })

  it('accepts entries with no notes at all (older backups)', () => {
    const result = parseBackup(JSON.stringify(validBackup()))
    expect(typeof result).toBe('object')
    if (typeof result !== 'string') expect('notes' in result.entries[0]).toBe(false)
  })

  it('treats an empty or spaces-only note as no note', () => {
    for (const blank of ['', '   ']) {
      const result = withNotes(blank)
      expect(typeof result).toBe('object')
      if (typeof result !== 'string') expect('notes' in result.entries[0]).toBe(false)
    }
  })

  it('accepts a note of exactly the maximum length, and rejects one character more', () => {
    expect(typeof withNotes('x'.repeat(MAX_NOTES_LENGTH))).toBe('object')
    expect(typeof withNotes('x'.repeat(MAX_NOTES_LENGTH + 1))).toBe('string')
  })

  it('rejects a note that is not text', () => {
    expect(typeof withNotes(42)).toBe('string')
    expect(typeof withNotes({ text: 'hi' })).toBe('string')
    expect(typeof withNotes(null)).toBe('string')
  })

  it('keeps line breaks and symbols as plain text', () => {
    const result = withNotes('line 1\nline 2 <b>not bold</b>')
    expect(typeof result).toBe('object')
    if (typeof result !== 'string') expect(result.entries[0].notes).toBe('line 1\nline 2 <b>not bold</b>')
  })
})

describe('parseBackup: rejects bad files with a message', () => {
  const rejects = (result: unknown): void => expect(typeof result).toBe('string')

  it('rejects text that is not JSON', () => rejects(parseBackup('hello')))
  it('rejects JSON that is not an object', () => {
    rejects(parseBackup('null'))
    rejects(parseBackup('[]'))
    rejects(parseBackup('42'))
  })
  it('rejects a file from another app', () => rejects(parseChanged((b) => { b.app = 'other' })))
  it('rejects an unknown version', () => rejects(parseChanged((b) => { (b as { version: number }).version = 2 })))
  it('rejects a missing list', () => {
    const backup: Partial<Backup> = validBackup()
    delete backup.entries
    rejects(parseBackup(JSON.stringify(backup)))
  })

  it('rejects a colour that is not #rrggbb (colours go into page styles)', () => {
    rejects(parseChanged((b) => { b.profiles[0].colour = 'red; background:url(x)' }))
    rejects(parseChanged((b) => { b.profiles[0].colour = '#fff' }))
  })

  it('accepts a profile picture only if it is a small JPEG data URL', () => {
    const photo = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQ'
    const ok = parseChanged((b) => { (b.profiles[0] as Record<string, unknown>).photo = photo })
    expect(typeof ok).toBe('object')
    if (typeof ok !== 'string') expect(ok.profiles[0].photo).toBe(photo)

    for (const bad of ['https://example.com/x.jpg', 'data:image/svg+xml;base64,AAAA', 'javascript:alert(1)', 5, '']) {
      rejects(parseChanged((b) => { (b.profiles[0] as Record<string, unknown>).photo = bad }))
    }
  })

  it('rejects an empty or very long profile name', () => {
    rejects(parseChanged((b) => { b.profiles[0].name = '   ' }))
    rejects(parseChanged((b) => { b.profiles[0].name = 'x'.repeat(31) }))
  })

  it('rejects duplicate ids', () => {
    rejects(parseChanged((b) => { b.profiles.push({ ...b.profiles[0] }) }))
    rejects(parseChanged((b) => { b.exercises.push({ ...b.exercises[0] }) }))
    rejects(parseChanged((b) => { b.entries.push({ ...b.entries[0] }) }))
  })

  it('rejects an exercise with an unknown type', () => {
    rejects(parseChanged((b) => { (b.exercises[0] as { type: string }).type = 'yoga' }))
  })

  it('rejects entries that point at a missing profile or exercise', () => {
    rejects(parseChanged((b) => { b.entries[0].profileId = 'ghost' }))
    rejects(parseChanged((b) => { b.entries[0].exerciseId = 'ghost' }))
  })

  it("rejects an entry whose type doesn't match its exercise", () => {
    rejects(parseChanged((b) => { b.entries[0].exerciseId = 'e2' }))
  })

  it('rejects impossible dates', () => {
    rejects(parseChanged((b) => { b.entries[0].date = '2026-02-31' }))
    rejects(parseChanged((b) => { b.entries[0].date = '20/12/2026' }))
  })

  it('rejects bad cardio numbers', () => {
    const set = (key: string, value: unknown) =>
      parseChanged((b) => { (b.entries[0] as Record<string, unknown>)[key] = value })
    rejects(set('distanceKm', 0))
    rejects(set('distanceKm', -1))
    rejects(set('distanceKm', '5'))
    rejects(set('durationMin', 0))
    rejects(set('difficulty', 0))
    rejects(set('difficulty', 101))
    expect(typeof parseChanged((b) => { (b.entries[0] as Record<string, unknown>).difficulty = 100 })).toBe('object')
    expect(typeof parseChanged((b) => { (b.entries[0] as Record<string, unknown>).difficulty = 55 })).toBe('object')
    rejects(set('difficulty', 5.5))
  })

  it('keeps the details of each set, and rejects a list that does not fit', () => {
    const set = (list: unknown) =>
      parseChanged((b) => { (b.entries[1] as Record<string, unknown>).setDetails = list })
    const s = (weightKg: unknown, reps: unknown) => ({ weightKg, reps })
    const list = [s(50, 10), s(60, 8), s(60, 6)] // heaviest is 60 kg x 8, as in the entry
    const good = set(list)
    expect(typeof good === 'string' ? good : good.entries[1]).toMatchObject({ weightKg: 60, reps: 8, sets: 3, setDetails: list })
    for (const bad of [list.slice(1), [s(70, 8), s(60, 8), s(60, 6)], [s(-1, 8), s(60, 8), s(60, 6)], [s(50, 0), s(60, 8), s(60, 6)], [s('50', 8), s(60, 8), s(60, 6)], [null, s(60, 8), s(60, 6)], 'x', null]) rejects(set(bad))
  })

  it('keeps the reps of each body weight set, and rejects a list that does not fit', () => {
    const good = parseChanged((b) => { Object.assign(b.entries[2], { setReps: [8, 10, 6] }) })
    expect(typeof good === 'string' ? good : good.entries[2]).toMatchObject({ reps: 10, sets: 3, setReps: [8, 10, 6] })
    for (const bad of [[8, 10], [8, 9, 6], [0, 10, 6], ['8', 10, 6], [2.5, 10, 6], 'x', null]) {
      rejects(parseChanged((b) => { Object.assign(b.entries[2], { setReps: bad }) }))
    }
  })

  it('rejects bad weights numbers', () => {
    const set = (key: string, value: unknown) =>
      parseChanged((b) => { (b.entries[1] as Record<string, unknown>)[key] = value })
    rejects(set('weightKg', -5))
    rejects(set('weightKg', null))
    rejects(set('reps', 0))
    rejects(set('sets', 2.5))
    rejects(set('sets', 0))
  })
})
