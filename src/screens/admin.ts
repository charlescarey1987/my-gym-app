// The Administrator page: everyone who has signed up, with buttons to block or
// delete an account and (for the main administrator) to add administrators.

import { getAccess, isAdmin } from '../access.ts'
import { allowedActions, deleteUser, listUsers, setAdmin, setBlocked, type AdminUser } from '../admin.ts'
import { getSignedInUserId } from '../auth.ts'
import { el } from '../dom.ts'
import { navigate } from '../router.ts'

function formatDay(timestamp: string | null): string {
  if (!timestamp) return 'never'
  return new Date(timestamp).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })
}

export function renderAdmin(container: HTMLElement): void {
  container.append(el('h1', undefined, 'Administrator'))
  const back = el('button', 'back', '← Back to Home')
  back.addEventListener('click', () => navigate('home'))
  container.append(back)

  if (!isAdmin()) {
    container.append(el('p', 'hint', 'Only an administrator can see this page.'))
    return
  }

  const message = el('p', 'error')
  message.setAttribute('role', 'alert')
  const count = el('p', 'hint', 'Loading users…')
  count.setAttribute('role', 'status')
  const list = el('ul', 'history-list')
  container.append(el('h2', undefined, 'Users'), count, message, list)
  void load()

  async function load(): Promise<void> {
    try {
      const users = await listUsers()
      count.textContent = `${users.length} ${users.length === 1 ? 'account' : 'accounts'}, newest first`
      list.replaceChildren(...users.map(renderUser))
    } catch (error) {
      count.textContent = ''
      message.textContent = error instanceof Error ? error.message : String(error)
    }
  }

  function renderUser(user: AdminUser): HTMLLIElement {
    const item = el('li', 'history-item admin-user')
    const label = user.name ?? user.email ?? 'No name'
    const isMe = user.id === getSignedInUserId()

    const text = el('div', 'history-text')
    text.append(el('div', 'history-title', isMe ? `${label} (you)` : label))
    if (user.email && user.email !== label) text.append(el('div', 'history-details', user.email))
    text.append(
      el('div', 'history-date', `Signed up ${formatDay(user.signed_up_at)}`),
      el('div', 'history-date', `Last signed in ${formatDay(user.last_sign_in_at)}`),
    )
    if (user.is_owner) text.append(el('span', 'badge', 'Main administrator'))
    else if (user.is_admin) text.append(el('span', 'badge', 'Administrator'))
    if (user.is_blocked) text.append(el('span', 'badge blocked', 'Blocked'))
    item.append(text)

    const actions = el('div', 'admin-actions')
    // `question` is asked first; the list is reloaded once the change is made.
    const addButton = (name: string, question: string, run: () => Promise<void>, className?: string): void => {
      const button = el('button', className, name)
      button.setAttribute('aria-label', `${name}: ${label}`)
      button.addEventListener('click', async () => {
        if (!confirm(question)) return
        message.textContent = ''
        actions.querySelectorAll('button').forEach((b) => (b.disabled = true))
        try {
          await run()
        } catch (error) {
          message.textContent = error instanceof Error ? error.message : String(error)
          message.scrollIntoView({ block: 'nearest' })
        }
        await load()
      })
      actions.append(button)
    }

    const allowed = allowedActions({ id: getSignedInUserId(), isOwner: getAccess() === 'owner' }, user)
    const who = user.email ? `${label} (${user.email})` : label
    if (allowed.changeAdmin) {
      if (user.is_admin) addButton('Remove administrator', `Stop ${who} being an administrator?`, () => setAdmin(user.id, false))
      else addButton('Make administrator', `Make ${who} an administrator? They will be able to see all users, and block or delete them.`, () => setAdmin(user.id, true))
    }
    if (allowed.manage) {
      if (user.is_blocked) addButton('Unblock', `Let ${who} use the app again?`, () => setBlocked(user.id, false))
      else addButton('Block', `Block ${who}? They won't be able to use their account until you unblock it. Nothing is deleted.`, () => setBlocked(user.id, true))
      addButton(
        'Delete account',
        `Permanently delete ${who}, with all their profiles and workouts? This cannot be undone.`,
        () => deleteUser(user.id),
        'danger',
      )
    }
    if (actions.childElementCount > 0) item.append(actions)
    return item
  }
}
