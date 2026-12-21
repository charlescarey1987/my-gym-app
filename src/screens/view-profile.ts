// A read-only look at another profile in the household (only if they have
// sharing turned on). Nothing here can change their data.

import { el } from '../dom.ts'
import { navigate } from '../router.ts'
import { getProfiles } from '../storage.ts'
import type { Profile } from '../types.ts'
import { renderAvatar } from './avatar.ts'
import { renderHistory } from './history.ts'
import { renderSummary } from './home.ts'
import { renderProgress } from './progress.ts'

type Section = 'summary' | 'history' | 'progress'

export function renderViewProfile(container: HTMLElement, viewer: Profile, targetId: string | null): void {
  const back = el('button', 'back', '← Back to Home')
  back.addEventListener('click', () => navigate('home'))
  container.append(back)

  const target = getProfiles().find((p) => p.id === targetId)
  if (!target || target.id === viewer.id || target.shared === false) {
    container.append(el('p', 'hint', "This profile isn't available to view."))
    return
  }

  const heading = el('div', 'home-heading')
  heading.append(renderAvatar(target, 'medium'), el('h1', undefined, `${target.name}'s workouts`))
  container.append(heading, el('p', 'hint', 'You are viewing this profile. You can look, but not change anything.'))

  const tabs = el('div', 'toggle')
  const body = el('div')
  const buttons: [Section, HTMLButtonElement][] = [
    ['summary', el('button', 'toggle-option', 'Summary')],
    ['history', el('button', 'toggle-option', 'History')],
    ['progress', el('button', 'toggle-option', 'Progress')],
  ]
  function show(section: Section): void {
    for (const [name, button] of buttons) {
      button.classList.toggle('selected', name === section)
      button.setAttribute('aria-pressed', String(name === section))
    }
    body.replaceChildren()
    if (section === 'summary') renderSummary(body, target!)
    else if (section === 'history') renderHistory(body, target!, undefined, true)
    else renderProgress(body, target!)
  }
  for (const [name, button] of buttons) {
    button.type = 'button'
    button.addEventListener('click', () => show(name))
    tabs.append(button)
  }
  container.append(tabs, body)
  show('summary')
}
