import { beforeEach, describe, expect, it, vi } from 'vitest'
import { parseBackup } from './backup.ts'
import {
  createPin,
  isUnlocked,
  lockAll,
  markLocked,
  markUnlocked,
  needsPin,
  PIN_PATTERN,
  recordFailure,
  recordSuccess,
  secondsUntilRetry,
  verifyPin,
} from './pin.ts'
import { fromRemote, toRemote, type RemoteRow } from './remote.ts'
import { addProfile, getAllData, getPendingChanges, getProfiles, setProfilePin, setProfileShared } from './storage.ts'

function memoryStore() {
  const m = new Map<string, string>()
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
  }
}

beforeEach(() => {
  vi.stubGlobal('localStorage', memoryStore())
  vi.stubGlobal('sessionStorage', memoryStore())
})

describe('PIN hashing', () => {
  it('accepts the right PIN and rejects a wrong one', async () => {
    const pin = await createPin('4821')
    expect(await verifyPin(pin, '4821')).toBe(true)
    expect(await verifyPin(pin, '4822')).toBe(false)
    expect(await verifyPin(pin, '')).toBe(false)
  })

  it('never stores the PIN itself, and salts each one differently', async () => {
    const a = await createPin('4821')
    const b = await createPin('4821')
    expect(JSON.stringify(a)).not.toContain('4821')
    expect(a.pinSalt).not.toBe(b.pinSalt)
    expect(a.pinHash).not.toBe(b.pinHash)
  })

  it('a profile with no PIN needs none', async () => {
    expect(await verifyPin({}, 'anything')).toBe(true)
  })

  it('only accepts 4 to 8 digits', () => {
    for (const ok of ['1234', '12345678']) expect(PIN_PATTERN.test(ok)).toBe(true)
    for (const bad of ['123', '123456789', 'abcd', '12 34', '']) expect(PIN_PATTERN.test(bad)).toBe(false)
  })
})

describe('unlocking for the session', () => {
  it('asks for the PIN until it has been typed, then not again this session', async () => {
    const profile = { ...addProfile('Sam', '#4f8cff'), ...(await createPin('1234')) }
    expect(needsPin(profile)).toBe(true)
    markUnlocked(profile.id)
    expect(isUnlocked(profile.id)).toBe(true)
    expect(needsPin(profile)).toBe(false)
    markLocked(profile.id)
    expect(needsPin(profile)).toBe(true)
  })

  it('lockAll (leaving a profile, or signing out) locks every unlocked profile again', async () => {
    const sam = { ...addProfile('Sam', '#4f8cff'), ...(await createPin('1234')) }
    const alex = { ...addProfile('Alex', '#ff6b6b'), ...(await createPin('5678')) }
    markUnlocked(sam.id)
    markUnlocked(alex.id)
    lockAll()
    expect(needsPin(sam)).toBe(true)
    expect(needsPin(alex)).toBe(true)
  })

  it('a profile without a PIN is never locked', () => {
    expect(needsPin(addProfile('Sam', '#4f8cff'))).toBe(false)
  })
})

describe('guessing limit', () => {
  it('waits 30 seconds after 5 wrong tries, per profile, and a right PIN resets it', () => {
    const t = 1_000_000
    for (let i = 0; i < 4; i++) recordFailure('a', t)
    expect(secondsUntilRetry('a', t)).toBe(0)
    recordFailure('a', t)
    expect(secondsUntilRetry('a', t)).toBe(30)
    expect(secondsUntilRetry('a', t + 31_000)).toBe(0)
    expect(secondsUntilRetry('b', t)).toBe(0)
    recordSuccess('a')
    for (let i = 0; i < 4; i++) recordFailure('a', t)
    expect(secondsUntilRetry('a', t)).toBe(0)
  })
})

describe('privacy settings', () => {
  it('sharing is on unless turned off, and turning it on again leaves no trace', () => {
    const p = addProfile('Sam', '#4f8cff')
    expect(getProfiles()[0].shared).toBeUndefined()
    setProfileShared(p.id, false)
    expect(getProfiles()[0].shared).toBe(false)
    setProfileShared(p.id, true)
    expect('shared' in getProfiles()[0]).toBe(false)
  })

  it('sets and removes a PIN, and queues the change for upload', async () => {
    const p = addProfile('Sam', '#4f8cff')
    setProfilePin(p.id, await createPin('1234'))
    expect(getProfiles()[0].pinHash).toBeTruthy()
    setProfilePin(p.id, null)
    expect('pinHash' in getProfiles()[0]).toBe(false)
    expect('pinSalt' in getProfiles()[0]).toBe(false)
    expect(getPendingChanges().some((c) => c.id === p.id)).toBe(true)
  })

  it('privacy settings survive being synced', async () => {
    const p = { ...addProfile('Sam', '#4f8cff'), ...(await createPin('1234')), shared: false }
    expect(fromRemote('profiles', toRemote('profiles', p) as RemoteRow)).toEqual(p)
    const open = addProfile('Alex', '#ff6b6b')
    expect(fromRemote('profiles', toRemote('profiles', open) as RemoteRow)).toEqual(open)
  })

  it('privacy settings survive a backup and restore', async () => {
    const p = addProfile('Sam', '#4f8cff')
    setProfilePin(p.id, await createPin('1234'))
    setProfileShared(p.id, false)
    const restored = parseBackup(JSON.stringify(getAllData()))
    expect(typeof restored).toBe('object')
    if (typeof restored === 'string') return
    expect(restored.profiles[0]).toEqual(getProfiles()[0])
  })

  it('rejects a backup with a damaged PIN or sharing setting', () => {
    const base = { app: 'gym-buddy', version: 1, exportedAt: 'x', exercises: [], entries: [], templates: [] }
    const profile = { id: 'p', name: 'Sam', colour: '#4f8cff' }
    expect(typeof parseBackup(JSON.stringify({ ...base, profiles: [{ ...profile, pinHash: 'x' }] }))).toBe('string')
    expect(typeof parseBackup(JSON.stringify({ ...base, profiles: [{ ...profile, shared: 'no' }] }))).toBe('string')
    expect(typeof parseBackup(JSON.stringify({ ...base, profiles: [profile] }))).toBe('object')
  })
})
