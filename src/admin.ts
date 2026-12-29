// What administrators can do. Each call is checked again by the database, which
// refuses anyone who isn't allowed.

import { supabase } from './supabase.ts'

export interface AdminUser {
  id: string
  email: string | null
  name: string | null
  signed_up_at: string
  last_sign_in_at: string | null
  is_blocked: boolean
  is_admin: boolean
  is_owner: boolean
}

// Runs one of the database functions; throws with a message to show if it fails.
async function call(name: string, args?: Record<string, unknown>): Promise<unknown> {
  if (!supabase) throw new Error('Online sync is not set up.')
  const { data, error } = await supabase.rpc(name, args)
  if (error) throw new Error(/fetch|network/i.test(error.message) ? "Can't reach the server. Check your connection." : error.message)
  return data
}

export async function listUsers(): Promise<AdminUser[]> {
  return (await call('admin_list_users')) as AdminUser[]
}

export async function setBlocked(userId: string, blocked: boolean): Promise<void> {
  await call('admin_set_blocked', { target: userId, blocked })
}

export async function deleteUser(userId: string): Promise<void> {
  await call('admin_delete_user', { target: userId })
}

export async function setAdmin(userId: string, makeAdmin: boolean): Promise<void> {
  await call('admin_set_admin', { target: userId, make_admin: makeAdmin })
}

// Which buttons to show for an account. The database applies the same rules.
export function allowedActions(
  me: { id: string | null; isOwner: boolean },
  user: Pick<AdminUser, 'id' | 'is_admin' | 'is_owner'>,
): { manage: boolean; changeAdmin: boolean } {
  if (user.id === me.id || user.is_owner) return { manage: false, changeAdmin: false }
  return { manage: me.isOwner || !user.is_admin, changeAdmin: me.isOwner }
}
