// Shown after someone follows the "reset your password" link in their email:
// choose a new password for the family account.

import { MIN_PASSWORD_LENGTH, setNewPassword, signOut } from '../auth.ts'
import { el } from '../dom.ts'
import { renderGateHero } from './gate-hero.ts'

export function renderNewPassword(container: HTMLElement): void {
  container.replaceChildren()
  renderGateHero(container, 'lock', 'Choose a new password')

  const form = el('form', 'card flush')
  const password = el('input')
  password.type = 'password'
  password.placeholder = `New password (at least ${MIN_PASSWORD_LENGTH} characters)`
  password.autocomplete = 'new-password'
  password.required = true
  password.setAttribute('aria-label', 'New password')

  const again = el('input')
  again.type = 'password'
  again.placeholder = 'Type it again'
  again.autocomplete = 'new-password'
  again.required = true
  again.setAttribute('aria-label', 'Confirm new password')

  const message = el('p', 'hint')
  message.setAttribute('role', 'alert')
  const submit = el('button', 'primary', 'Save new password')
  submit.type = 'submit'
  form.append(password, again, message, submit)

  form.addEventListener('submit', async (event) => {
    event.preventDefault()
    if (password.value.length < MIN_PASSWORD_LENGTH) {
      message.textContent = `Use a password of at least ${MIN_PASSWORD_LENGTH} characters.`
      return
    }
    if (password.value !== again.value) {
      message.textContent = 'The two passwords are different.'
      return
    }
    submit.disabled = true
    // On success the app redraws itself and you are signed in with the new password.
    const error = await setNewPassword(password.value)
    if (error) {
      message.textContent = error
      submit.disabled = false
    }
  })

  const cancel = el('button', 'switch', 'Cancel')
  cancel.type = 'button'
  cancel.addEventListener('click', () => void signOut())
  container.append(form, cancel)
}
