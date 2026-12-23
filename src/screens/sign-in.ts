// The household sign-in screen: Google sign-in only. Shown before the profile
// picker whenever online sync is set up and nobody is signed in. The first
// Google sign-in also creates the family account.

import { signInWithGoogle } from '../auth.ts'
import { el } from '../dom.ts'

export function renderSignIn(container: HTMLElement): void {
  container.replaceChildren(el('h1', 'profiles-title', 'Sign in'))
  container.append(
    el(
      'p',
      'hint',
      'Sign in with Google to see your family account on this device. Everyone then adds their own profile inside it.',
    ),
  )

  const googleCard = el('div', 'card')
  const google = el('button', 'google', 'Continue with Google')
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
  container.append(googleCard)

  const privacy = el('a', 'privacy-link', 'Privacy policy')
  privacy.href = `${import.meta.env.BASE_URL}privacy.html`
  container.append(privacy)
}
