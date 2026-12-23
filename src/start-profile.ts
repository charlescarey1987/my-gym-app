// Decides what to show right after signing in: a profile's Home screen, or
// "Who's training?" when it isn't clear whose profile to open.

import { MAX_PROFILE_NAME_LENGTH } from './storage.ts'
import type { Profile } from './types.ts'

export type Start =
  | { kind: 'open'; profileId: string }
  | { kind: 'create'; name: string } // first sign-in: make a profile with this name
  | { kind: 'wait' } // the first sync is still running
  | { kind: 'pick' } // ask "Who's training?"

export function decideStart(info: {
  profiles: Pick<Profile, 'id'>[]
  lastProfileId: string | null
  accountName: string | null
  dataIsOurs: boolean // this device's data belongs to the signed-in account
  syncing: boolean
  syncedSinceSignIn: boolean
}): Start {
  const { profiles, lastProfileId } = info
  const waitOrPick: Start = { kind: info.syncing ? 'wait' : 'pick' }
  if (!info.dataIsOurs) return waitOrPick

  if (lastProfileId && profiles.some((p) => p.id === lastProfileId)) {
    return { kind: 'open', profileId: lastProfileId }
  }
  if (profiles.length === 1) return { kind: 'open', profileId: profiles[0].id }
  if (profiles.length > 1) return { kind: 'pick' }

  // No profiles. Only make one once a sync has shown there are none online
  // either, or a second device would create a duplicate.
  if (!info.syncedSinceSignIn) return waitOrPick
  const name = firstName(info.accountName)
  return name ? { kind: 'create', name } : { kind: 'pick' }
}

export function firstName(fullName: string | null): string {
  return (fullName ?? '').trim().split(/\s+/)[0].slice(0, MAX_PROFILE_NAME_LENGTH)
}
