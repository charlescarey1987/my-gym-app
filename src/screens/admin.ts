// The Administrator page: everyone who has signed up, with buttons to block or
// delete an account and (for the main administrator) to add administrators.

import { getAccess, isAdmin } from '../access.ts'
import { allowedActions, deleteUser, listUsers, setAdmin, setBlocked, type AdminUser } from '../admin.ts'
import { getSignedInUserId } from '../auth.ts'
import { el } from '../dom.ts'
import { iconButton, renderIcon, type IconName } from '../icons.ts'
import { navigate } from '../router.ts'
import { renderAvatar } from './avatar.ts'

function formatDay(timestamp: string | null): string {
  if (!timestamp) return 'never'
  return new Date(timestamp).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })
}

export function renderAdmin(container: HTMLElement): void {
  container.classList.add('admin-page')
  const back = el('button', 'back', '← Back to Home')
  back.addEventListener('click', () => navigate('home'))
  const title = el('div', 'progress-title')
  title.append(el('h1', undefined, 'Administrator'))
  container.append(back, title)

  if (!isAdmin()) {
    container.append(el('p', 'hint', 'Only an administrator can see this page.'))
    return
  }

  const message = el('p', 'error')
  message.setAttribute('role', 'alert')
  const count = el('p', 'hint', 'Loading users…')
  count.setAttribute('role', 'status')
  const list = el('div', 'admin-list')
  const open = new Set<string>() // whose details are open, kept when the list reloads

  // Only worth showing once there are more than a few people.
  let users: AdminUser[] = []
  const searchBox = el('label', 'search-box')
  const search = el('input')
  search.type = 'search'
  search.placeholder = 'Find someone by name or email'
  search.setAttribute('aria-label', 'Find someone by name or email')
  search.addEventListener('input', showUsers)
  searchBox.append(renderIcon('search', 'icon'), search)
  searchBox.hidden = true
  container.append(count, message, searchBox, list)
  void load()

  async function load(): Promise<void> {
    try {
      users = await listUsers()
      count.textContent = `${users.length} ${users.length === 1 ? 'account' : 'accounts'}, newest first`
      searchBox.hidden = users.length <= 5
      showUsers()
    } catch (error) {
      count.textContent = ''
      message.textContent = error instanceof Error ? error.message : String(error)
    }
  }

  function showUsers(): void {
    const wanted = search.value.trim().toLowerCase()
    const found = users.filter((u) => `${u.name ?? ''} ${u.email ?? ''}`.toLowerCase().includes(wanted))
    list.replaceChildren(...(found.length > 0 ? found.map(renderUser) : [el('p', 'hint', 'Nobody matches that.')]))
  }

  function renderUser(user: AdminUser): HTMLElement {
    const label = user.name ?? user.email ?? 'No name'
    const isMe = user.id === getSignedInUserId()

    // One line per person, which opens to show the details and the buttons.
    const item = el('details', 'card flush fold-card admin-user')
    item.open = open.has(user.id)
    item.addEventListener('toggle', () => {
      if (item.open) open.add(user.id)
      else open.delete(user.id)
    })
    const summary = el('summary')
    const text = el('div', 'day-text')
    const name = el('h3', undefined, isMe ? `${label} (you)` : label)
    text.append(name)
    if (user.is_owner) text.append(el('span', 'badge', 'Main administrator'))
    else if (user.is_admin) text.append(el('span', 'badge', 'Administrator'))
    if (user.is_blocked) text.append(el('span', 'badge blocked', 'Blocked'))
    if (text.childElementCount === 1) text.append(el('span', 'group-count', `Signed up ${formatDay(user.signed_up_at)}`))
    summary.append(renderAvatar({ name: label, colour: user.is_blocked ? '#5b6478' : '#4169e1' }, 'medium'), text)

    const body = el('div', 'fold-body')
    if (user.email && user.email !== label) body.append(el('div', 'admin-email', user.email))
    body.append(
      el('div', 'hint', `Signed up ${formatDay(user.signed_up_at)}`),
      el('div', 'hint', `Last signed in ${formatDay(user.last_sign_in_at)}`),
    )
    item.append(summary, body)

    const actions = el('div', 'admin-actions')
    // `question` is asked first; the list is reloaded once the change is made.
    const addButton = (icon: IconName, name: string, question: string, run: () => Promise<void>, className = ''): void => {
      const button = iconButton(className, icon, name)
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
      if (user.is_admin) addButton('shield', 'Remove administrator', `Stop ${who} being an administrator?`, () => setAdmin(user.id, false))
      else addButton('shield', 'Make administrator', `Make ${who} an administrator? They will be able to see all users, and block or delete them.`, () => setAdmin(user.id, true))
    }
    if (allowed.manage) {
      if (user.is_blocked) addButton('check', 'Unblock', `Let ${who} use the app again?`, () => setBlocked(user.id, false))
      else addButton('lock', 'Block', `Block ${who}? They won't be able to use their account until you unblock it. Nothing is deleted.`, () => setBlocked(user.id, true))
      addButton(
        'trash',
        'Delete account',
        `Permanently delete ${who}, with all their profiles and workouts? This cannot be undone.`,
        () => deleteUser(user.id),
        'danger',
      )
    }
    if (actions.childElementCount > 0) body.append(actions)
    return item
  }
}
