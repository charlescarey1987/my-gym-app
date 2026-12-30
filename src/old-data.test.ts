// Data saved by older versions of the app can hold settings that no longer exist
// (a PIN, and whether a profile was shared). They must be ignored, not break anything.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { parseBackup } from './backup.ts'
import { fromRemote, toRemote, type RemoteRow } from './remote.ts'
import { getAllData, getPendingChanges, getProfiles, updateProfile } from './storage.ts'

const profile = { id: 'p', name: 'Sam', colour: '#4f8cff' }
const old = { ...profile, pinHash: 'hash', pinSalt: 'salt' }

beforeEach(() => {
  const m = new Map<string, string>()
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
  })
})

describe('settings from older versions', () => {
  it('leaves out a PIN saved on this device, also from backups', () => {
    localStorage.setItem('gym.profiles', JSON.stringify([old]))
    expect(getProfiles()).toEqual([profile])
    expect(getAllData().profiles).toEqual([profile])
  })

  it('wipes the saved PIN when the profile is next changed, here and online', () => {
    localStorage.setItem('gym.profiles', JSON.stringify([old]))
    updateProfile('p', { name: 'Samuel' })
    expect(localStorage.getItem('gym.profiles')).not.toContain('hash')
    expect(getPendingChanges().some((c) => c.id === 'p')).toBe(true)
    expect(toRemote('profiles', getProfiles()[0])).toMatchObject({ name: 'Samuel', pin_hash: null, pin_salt: null })
  })

  it('ignores a PIN that is still saved online', () => {
    const row = { ...toRemote('profiles', profile), pin_hash: 'hash', pin_salt: 'salt' } as RemoteRow
    expect(fromRemote('profiles', row)).toEqual(profile)
  })

  it('restores an older backup without its PIN or sharing setting', () => {
    const base = { app: 'gym-buddy', version: 1, exportedAt: 'x', exercises: [], entries: [], templates: [] }
    for (const extra of [{ pinHash: 'hash', pinSalt: 'salt' }, { pinHash: 'damaged' }, { shared: false }, {}]) {
      const result = parseBackup(JSON.stringify({ ...base, profiles: [{ ...profile, ...extra }] }))
      expect(typeof result === 'string' ? result : result.profiles).toEqual([profile])
    }
  })
})
