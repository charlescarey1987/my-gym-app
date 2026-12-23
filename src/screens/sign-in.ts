// The household sign-in screen: Google or Facebook sign-in. Shown before the
// profile picker whenever online sync is set up and nobody is signed in. The
// first sign-in also creates the family account.

import { signInWithProvider, type SocialProvider } from '../auth.ts'
import { el } from '../dom.ts'

export function renderSignIn(container: HTMLElement): void {
  container.replaceChildren(el('h1', 'profiles-title', 'Sign in'))
  container.append(
    el(
      'p',
      'hint',
      'Sign in with Google or Facebook to see your family account on this device. Everyone then adds their own profile inside it.',
    ),
  )

  const card = el('div', 'card social-sign-in')
  const message = el('p', 'hint')
  message.setAttribute('role', 'alert')

  const buttons: HTMLButtonElement[] = []
  const addButton = (provider: SocialProvider, label: string): void => {
    const button = el('button', provider, label)
    button.type = 'button'
    button.addEventListener('click', async () => {
      buttons.forEach((b) => (b.disabled = true))
      message.textContent = ''
      const error = await signInWithProvider(provider)
      if (error) {
        message.textContent = error
        buttons.forEach((b) => (b.disabled = false))
      }
    })
    buttons.push(button)
    card.append(button)
  }
  addButton('google', 'Continue with Google')
  addButton('facebook', 'Continue with Facebook')
  card.append(message)
  container.append(card)

  const privacy = el('a', 'privacy-link', 'Privacy policy')
  privacy.href = `${import.meta.env.BASE_URL}privacy.html`
  container.append(privacy)
}
