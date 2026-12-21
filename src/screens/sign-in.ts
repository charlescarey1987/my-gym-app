// The household sign-in screen. Shown before the profile picker whenever online
// sync is set up and nobody is signed in. (The household account itself is
// created once, in the Supabase dashboard.)

import { signIn } from '../auth.ts'
import { el } from '../dom.ts'

export function renderSignIn(container: HTMLElement): void {
  container.replaceChildren(el('h1', 'profiles-title', 'Sign in'))
  container.append(
    el('p', 'hint', 'Sign in with your household account to see your data on this device.'),
  )

  const form = el('form', 'card')

  const email = el('input')
  email.type = 'email'
  email.placeholder = 'Email'
  email.autocomplete = 'username'
  email.required = true
  email.setAttribute('aria-label', 'Email')

  const password = el('input')
  password.type = 'password'
  password.placeholder = 'Password'
  password.autocomplete = 'current-password'
  password.required = true
  password.setAttribute('aria-label', 'Password')

  const error = el('p', 'hint')
  error.setAttribute('role', 'alert')

  const submit = el('button', 'primary', 'Sign in')
  submit.type = 'submit'

  form.append(email, password, error, submit)
  form.addEventListener('submit', async (event) => {
    event.preventDefault()
    submit.disabled = true
    error.textContent = ''
    // On success, auth.ts notices the new session and the app redraws itself.
    const message = await signIn(email.value, password.value)
    if (message) {
      error.textContent = message
      submit.disabled = false
    }
  })

  container.append(form)
}
