// Shown instead of the app when an administrator has blocked this account.

import { el } from '../dom.ts'
import { syncNow } from '../sync.ts'
import { renderSignOut } from './sign-out.ts'

const CONTACT_EMAIL = 'careysgymtracker@gmail.com' // the same address as on the privacy page

export function renderBlocked(container: HTMLElement): void {
  container.append(el('h1', 'profiles-title', 'Account blocked'))
  const card = el('section', 'card')
  const contact = el('a', undefined, CONTACT_EMAIL)
  contact.href = `mailto:${CONTACT_EMAIL}`
  const help = el('p', undefined, 'If you think this is a mistake, email ')
  help.append(contact, '.')
  const again = el('button', undefined, 'Check again')
  again.addEventListener('click', () => void syncNow())
  card.append(el('p', undefined, 'An administrator has blocked this account, so it can’t be used at the moment.'), help, again)
  container.append(card)
  renderSignOut(container)
}
