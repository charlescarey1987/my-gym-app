// The sign-in screen: what the app is, then Google or Facebook sign-in. Shown
// whenever online sync is set up and nobody is signed in. The first sign-in also
// creates the account.

import { signInWithProvider, type SocialProvider } from '../auth.ts'
import { el } from '../dom.ts'
import { renderIcon, type IconName } from '../icons.ts'

// The companies' own logos, which their sign-in buttons should carry.
const LOGOS: Record<SocialProvider, [colour: string, path: string][]> = {
  google: [
    ['#4285f4', 'M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z'],
    ['#34a853', 'M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z'],
    ['#fbbc05', 'M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z'],
    ['#ea4335', 'M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z'],
  ],
  facebook: [['#ffffff', 'M24 12a12 12 0 10-13.88 11.85v-8.38H7.08V12h3.04V9.36c0-3 1.79-4.67 4.53-4.67 1.31 0 2.69.24 2.69.24v2.95h-1.51c-1.49 0-1.96.93-1.96 1.87V12h3.33l-.53 3.47h-2.8v8.38A12 12 0 0024 12z']],
}

function renderLogo(provider: SocialProvider): SVGSVGElement {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  svg.setAttribute('viewBox', '0 0 24 24')
  svg.setAttribute('class', 'logo')
  svg.setAttribute('aria-hidden', 'true')
  for (const [colour, d] of LOGOS[provider]) {
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path')
    path.setAttribute('fill', colour)
    path.setAttribute('d', d)
    svg.append(path)
  }
  return svg
}

const FEATURES: [icon: IconName, text: string][] = [
  ['dumbbell', 'Log weights, cardio and body weight'],
  ['chart', 'See how you are improving'],
  ['trophy', 'Celebrate your personal bests'],
]

export function renderSignIn(container: HTMLElement): void {
  container.classList.add('gate-page')

  const hero = el('header', 'hero')
  const logo = el('img', 'hero-logo')
  logo.src = `${import.meta.env.BASE_URL}favicon.svg`
  logo.alt = ''
  hero.append(logo, el('h1', undefined, "Carey's Gym Buddy"))

  const features = el('ul', 'features')
  for (const [icon, text] of FEATURES) {
    const item = el('li')
    item.append(renderIcon(icon, `icon ${icon}`), el('span', undefined, text))
    features.append(item)
  }

  const card = el('section', 'card flush social-sign-in')
  card.append(el('h2', undefined, 'Sign in to get started'))
  const message = el('p', 'error')
  message.setAttribute('role', 'alert')

  const buttons: HTMLButtonElement[] = []
  const addButton = (provider: SocialProvider, label: string): void => {
    const button = el('button', `with-icon ${provider}`)
    button.type = 'button'
    button.append(renderLogo(provider), el('span', undefined, label))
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
  card.append(message, el('p', 'hint', 'New here? This creates your account too. Your workouts are then saved online, ready on any device you sign in on.'))

  const privacy = el('a', 'privacy-link', 'Privacy policy')
  privacy.href = `${import.meta.env.BASE_URL}privacy.html`
  container.replaceChildren(hero, features, card, privacy)
}
