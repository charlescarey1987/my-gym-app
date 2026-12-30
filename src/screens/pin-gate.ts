// Shown instead of a profile that has a PIN until the PIN is typed.

import { el } from '../dom.ts'
import { iconHeading } from '../icons.ts'
import { markUnlocked, recordFailure, recordSuccess, secondsUntilRetry, verifyPin } from '../pin.ts'
import type { Profile } from '../types.ts'
import { renderAvatar } from './avatar.ts'

export function renderPinGate(
  container: HTMLElement,
  profile: Profile,
  onUnlocked: () => void,
  onSwitchProfile: () => void,
): void {
  container.replaceChildren()
  container.classList.add('gate-page')
  const heading = el('header', 'hero')
  heading.append(renderAvatar(profile, 'huge'), el('h1', undefined, `Hi, ${profile.name}!`))
  container.append(heading)

  const form = el('form', 'card flush pin-card')
  form.append(iconHeading('lock', 'Enter your PIN'))

  const input = el('input')
  input.type = 'password'
  input.inputMode = 'numeric'
  input.autocomplete = 'off'
  input.maxLength = 8
  input.placeholder = 'PIN'
  input.required = true
  input.setAttribute('aria-label', 'PIN')

  const message = el('p', 'hint')
  message.setAttribute('role', 'alert')
  const submit = el('button', 'primary', 'Unlock')
  submit.type = 'submit'

  form.addEventListener('submit', async (event) => {
    event.preventDefault()
    const wait = secondsUntilRetry(profile.id)
    if (wait > 0) {
      message.textContent = `Too many tries. Wait ${wait} seconds.`
      return
    }
    submit.disabled = true
    const ok = await verifyPin(profile, input.value)
    if (ok) {
      recordSuccess(profile.id)
      markUnlocked(profile.id)
      onUnlocked()
      return
    }
    recordFailure(profile.id)
    const after = secondsUntilRetry(profile.id)
    message.textContent = after > 0 ? `Too many tries. Wait ${after} seconds.` : 'That PIN is not right.'
    input.value = ''
    submit.disabled = false
    input.focus()
  })

  form.append(input, message, submit)
  const other = el('button', 'switch', 'Switch profile')
  other.addEventListener('click', onSwitchProfile)
  container.append(form, other)
  input.focus()
}
