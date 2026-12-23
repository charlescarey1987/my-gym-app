// The household sign-in screen, with a "Create account" mode for starting a new
// family account. Shown before the profile picker whenever online sync is set
// up and nobody is signed in.

import { createAccount, MIN_PASSWORD_LENGTH, requestPasswordReset, signIn, signInWithGoogle } from '../auth.ts'
import { el } from '../dom.ts'

export function renderSignIn(container: HTMLElement, mode: 'sign-in' | 'create' = 'sign-in'): void {
  const creating = mode === 'create'
  container.replaceChildren(el('h1', 'profiles-title', creating ? 'Create family account' : 'Sign in'))
  container.append(
    el(
      'p',
      'hint',
      creating
        ? 'One account for your whole family. Everyone then adds their own profile inside it, on any device.'
        : 'Sign in with your family account to see your data on this device.',
    ),
  )

  // Google: no password to remember, and Google has already checked the email.
  const googleCard = el('div', 'card')
  const google = el('button', 'google', creating ? 'Create account with Google' : 'Continue with Google')
  google.type = 'button'
  const googleMessage = el('p', 'hint')
  googleMessage.setAttribute('role', 'alert')
  google.addEventListener('click', async () => {
    google.disabled = true
    googleMessage.textContent = ''
    const error = await signInWithGoogle()
    if (error) {
      googleMessage.textContent = error
      google.disabled = false
    }
  })
  googleCard.append(google, googleMessage)
  container.append(googleCard, el('p', 'or-divider', creating ? 'or create one with an email and password' : 'or sign in with email'))

  const form = el('form', 'card')

  const email = el('input')
  email.type = 'email'
  email.placeholder = 'Email'
  email.autocomplete = 'username'
  email.required = true
  email.setAttribute('aria-label', 'Email')

  const password = el('input')
  password.type = 'password'
  password.placeholder = creating ? `Password (at least ${MIN_PASSWORD_LENGTH} characters)` : 'Password'
  password.autocomplete = creating ? 'new-password' : 'current-password'
  password.required = true
  password.minLength = creating ? MIN_PASSWORD_LENGTH : 1
  password.setAttribute('aria-label', 'Password')

  const again = el('input')
  again.type = 'password'
  again.placeholder = 'Type the password again'
  again.autocomplete = 'new-password'
  again.required = true
  again.setAttribute('aria-label', 'Confirm password')

  const message = el('p', 'hint')
  message.setAttribute('role', 'alert')

  const submit = el('button', 'primary', creating ? 'Create account' : 'Sign in')
  submit.type = 'submit'

  form.append(email, password)
  if (creating) form.append(again)
  form.append(message, submit)

  form.addEventListener('submit', async (event) => {
    event.preventDefault()
    message.textContent = ''
    if (creating) {
      if (password.value.length < MIN_PASSWORD_LENGTH) {
        message.textContent = `Use a password of at least ${MIN_PASSWORD_LENGTH} characters.`
        return
      }
      if (password.value !== again.value) {
        message.textContent = 'The two passwords are different.'
        return
      }
    }
    submit.disabled = true
    // On success, auth.ts notices the new session and the app redraws itself.
    if (creating) {
      const result = await createAccount(email.value, password.value)
      if (result.kind === 'confirm') {
        // Email confirmation is on: send them to sign in once they have confirmed.
        renderSignIn(container, 'sign-in')
        const note = el('p', 'hint', result.message ?? '')
        note.setAttribute('role', 'status')
        container.querySelector('h1')?.after(note)
        return
      }
      if (result.kind === 'error') {
        message.textContent = result.message ?? ''
        submit.disabled = false
      }
    } else {
      const error = await signIn(email.value, password.value)
      if (error) {
        message.textContent = error
        submit.disabled = false
      }
    }
  })

  container.append(form)

  if (!creating) {
    const forgot = el('button', 'switch', 'Forgot password?')
    forgot.type = 'button'
    forgot.addEventListener('click', () => renderForgotPassword(container, email.value))
    container.append(forgot)
  }

  const switchMode = el('button', 'switch', creating ? 'I already have an account' : 'Create new family account')
  switchMode.type = 'button'
  switchMode.addEventListener('click', () => renderSignIn(container, creating ? 'sign-in' : 'create'))
  container.append(switchMode)

  const privacy = el('a', 'privacy-link', 'Privacy policy')
  privacy.href = `${import.meta.env.BASE_URL}privacy.html`
  container.append(privacy)
}

// "Forgot password?": asks for the email and sends a link to choose a new one.
function renderForgotPassword(container: HTMLElement, emailSoFar: string): void {
  container.replaceChildren(el('h1', 'profiles-title', 'Reset password'))
  container.append(el('p', 'hint', 'Type the email you used for your family account and we will email you a link to choose a new password.'))

  const form = el('form', 'card')
  const email = el('input')
  email.type = 'email'
  email.placeholder = 'Email'
  email.autocomplete = 'username'
  email.required = true
  email.value = emailSoFar
  email.setAttribute('aria-label', 'Email')

  const message = el('p', 'hint')
  message.setAttribute('role', 'status')
  const submit = el('button', 'primary', 'Send reset link')
  submit.type = 'submit'
  form.append(email, message, submit)

  form.addEventListener('submit', async (event) => {
    event.preventDefault()
    submit.disabled = true
    message.textContent = ''
    const error = await requestPasswordReset(email.value)
    if (error) {
      message.textContent = error
      submit.disabled = false
      return
    }
    // The same wording whether or not the email has an account.
    message.textContent = 'If that email has an account, a reset link is on its way. Check your inbox (and spam), then open the link.'
    submit.textContent = 'Send again'
    submit.disabled = false
  })

  const back = el('button', 'switch', 'Back to sign in')
  back.type = 'button'
  back.addEventListener('click', () => renderSignIn(container, 'sign-in'))
  container.append(form, back)
}
