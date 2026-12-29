// A "Sign out" button for the household account, shown at the bottom of the
// "Who's training?" and Home screens. Only appears when online sync is set up
// (without it there is no account to sign out of). Signing out shows the
// sign-in screen.

import { getSignedInEmail, signOut } from '../auth.ts'
import { el } from '../dom.ts'
import { iconButton } from '../icons.ts'
import { syncConfigured } from '../supabase.ts'

export function renderSignOut(container: HTMLElement): void {
  if (!syncConfigured) return
  const out = iconButton('switch danger', 'exit', 'Sign out')
  out.type = 'button'
  out.addEventListener('click', () => void signOut())
  container.append(out)

  const email = getSignedInEmail()
  if (email) container.append(el('p', 'hint signed-in-as', `Signed in as ${email}`))
}
