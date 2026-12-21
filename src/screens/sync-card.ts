// The "Online sync" card on the Settings screen: shows whether everything is
// saved online, lets you sync now, and lets you sign out of the household account.

import { getSignedInEmail, signOut } from '../auth.ts'
import { el } from '../dom.ts'
import { getSyncStatus, onSyncStatus, syncNow } from '../sync.ts'
import { syncConfigured } from '../supabase.ts'

export function statusText(): string {
  const s = getSyncStatus()
  const waiting = s.pending === 1 ? '1 change waiting to upload' : `${s.pending} changes waiting to upload`
  switch (s.state) {
    case 'syncing':
      return 'Syncing…'
    case 'offline':
      return s.pending > 0 ? `Offline. ${waiting}.` : 'Offline. Changes will sync when you are back online.'
    case 'error':
      return `Sync problem: ${s.message ?? 'unknown error'}${s.pending > 0 ? ` (${waiting})` : ''}`
    case 'choose':
      return 'Waiting for your choice.'
    default:
      if (s.pending > 0) return `${waiting}.`
      return s.lastSyncedAt ? 'Everything is saved online.' : 'Not synced yet.'
  }
}

export function renderSyncCard(container: HTMLElement): void {
  if (!syncConfigured) return
  const card = el('section', 'card')
  card.append(el('h2', undefined, 'Online sync'))
  const email = getSignedInEmail()
  if (email) card.append(el('p', 'hint', `Household account: ${email}`))

  const status = el('p', undefined, statusText())
  status.setAttribute('role', 'status')
  const stop = onSyncStatus(() => {
    if (!card.isConnected) return stop() // this screen was replaced
    status.textContent = statusText()
  })

  const row = el('div', 'button-row')
  const now = el('button', undefined, 'Sync now')
  now.addEventListener('click', () => void syncNow())
  const out = el('button', 'danger', 'Sign out')
  out.addEventListener('click', () => void signOut())
  row.append(now, out)

  card.append(status, row, el('p', 'hint', 'Signing out hides your data on this device. Anything not yet uploaded is kept and uploads when you sign back in.'))
  container.append(card)
}
