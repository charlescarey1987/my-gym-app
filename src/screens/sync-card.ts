// The "Online sync" card on the Settings screen: shows whether everything is
// saved online, lets you sync now, and lets you sign out.

import { getSignedInEmail, signOut } from '../auth.ts'
import { el } from '../dom.ts'
import { iconButton, iconHeading, renderIcon, type IconName } from '../icons.ts'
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

// The icon and colour that go with the status text.
function statusLook(): [icon: IconName, tone: string] {
  const s = getSyncStatus()
  if (s.state === 'syncing') return ['sync', 'busy']
  if (s.state === 'error') return ['alert', 'problem']
  if (s.state === 'idle' && s.pending === 0 && s.lastSyncedAt) return ['check', 'good']
  return ['cloud', '']
}

export function renderSyncCard(container: HTMLElement): void {
  if (!syncConfigured) return
  const card = el('section', 'card')
  card.append(iconHeading('cloud', 'Online sync'))

  const status = el('div')
  const text = el('p')
  text.setAttribute('role', 'status')
  function update(): void {
    const [icon, tone] = statusLook()
    status.className = `sync-status ${tone}`
    text.textContent = statusText()
    status.replaceChildren(renderIcon(icon, 'icon'), text)
  }
  update()
  const stop = onSyncStatus(() => {
    if (!card.isConnected) return stop() // this screen was replaced
    update()
  })
  card.append(status)
  const email = getSignedInEmail()
  if (email) card.append(el('p', 'hint signed-in-email', `Signed in as ${email}`))

  const row = el('div', 'button-row')
  const now = iconButton('', 'sync', 'Sync now')
  now.addEventListener('click', () => void syncNow())
  const out = iconButton('danger', 'exit', 'Sign out')
  out.addEventListener('click', () => void signOut())
  row.append(now, out)

  card.append(row, el('p', 'hint', 'Signing out hides your data on this device. Anything not yet uploaded is kept and uploads when you sign back in.'))
  container.append(card)
}
