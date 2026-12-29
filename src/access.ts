// What the signed-in account may do: an ordinary user, an administrator, or
// blocked. The database decides (see supabase/migrations/003_admin.sql) and
// enforces it; the app only uses the answer to choose what to show.

import { getSignedInUserId } from './auth.ts'
import { getSavedAccess, saveAccess } from './storage.ts'
import { supabase } from './supabase.ts'

const ACCESS = ['user', 'admin', 'owner', 'blocked', 'gone'] as const
export type Access = (typeof ACCESS)[number]

let onChange: () => void = () => {}

export function onAccessChange(callback: () => void): void {
  onChange = callback
}

// The last answer for this account, remembered so it also holds while offline.
export function getAccess(userId: string | null = getSignedInUserId()): Access {
  const saved = getSavedAccess()
  return (saved && saved.userId === userId && ACCESS.find((a) => a === saved.access)) || 'user'
}

export function isAdmin(): boolean {
  const access = getAccess()
  return access === 'admin' || access === 'owner'
}

// Asks the database again. Runs at the start of every sync. If it can't be
// reached, the last answer stands.
export async function checkAccess(userId: string): Promise<Access> {
  const before = getAccess(userId)
  if (!supabase) return before
  const { data, error } = await supabase.rpc('my_access')
  const access = ACCESS.find((a) => a === data)
  if (error || !access) return before
  if (access !== before) {
    saveAccess({ userId, access })
    onChange()
  }
  return access
}
