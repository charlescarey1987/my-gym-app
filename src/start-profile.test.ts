import { describe, expect, it } from 'vitest'
import { decideStart, firstName } from './start-profile.ts'

const base = {
  profiles: [{ id: 'a' }],
  lastProfileId: null,
  accountName: 'Sam Smith',
  dataIsOurs: true,
  syncing: false,
  syncedSinceSignIn: true,
}

describe('decideStart', () => {
  it('opens the only profile', () => {
    expect(decideStart(base)).toEqual({ kind: 'open', profileId: 'a' })
  })
  it('with several, opens the one last used here, otherwise asks', () => {
    const profiles = [{ id: 'a' }, { id: 'b' }]
    expect(decideStart({ ...base, profiles, lastProfileId: 'b' })).toEqual({ kind: 'open', profileId: 'b' })
    expect(decideStart({ ...base, profiles })).toEqual({ kind: 'pick' })
    expect(decideStart({ ...base, profiles, lastProfileId: 'deleted' })).toEqual({ kind: 'pick' })
  })
  it('creates a first profile from the Google or Facebook name', () => {
    expect(decideStart({ ...base, profiles: [] })).toEqual({ kind: 'create', name: 'Sam' })
  })
  it('asks when a new account has no name (email sign-up)', () => {
    expect(decideStart({ ...base, profiles: [], accountName: null })).toEqual({ kind: 'pick' })
  })
  it('never creates a profile before a sync has finished', () => {
    const info = { ...base, profiles: [], syncedSinceSignIn: false }
    expect(decideStart({ ...info, syncing: true })).toEqual({ kind: 'wait' })
    expect(decideStart(info)).toEqual({ kind: 'pick' })
  })
  it("never opens another account's leftover data", () => {
    const info = { ...base, dataIsOurs: false, lastProfileId: 'a' }
    expect(decideStart({ ...info, syncing: true })).toEqual({ kind: 'wait' })
    expect(decideStart(info)).toEqual({ kind: 'pick' })
  })
})

describe('firstName', () => {
  it('takes the first word and copes with nothing', () => {
    expect(firstName('  Sam  Smith ')).toBe('Sam')
    expect(firstName(null)).toBe('')
    expect(firstName('x'.repeat(50))).toHaveLength(30)
  })
})
