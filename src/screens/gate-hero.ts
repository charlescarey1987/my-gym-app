// The top of the screens shown instead of the app (e.g. "Account blocked"): a big
// icon in a circle with the heading under it.

import { el } from '../dom.ts'
import { renderIcon, type IconName } from '../icons.ts'

export function renderGateHero(container: HTMLElement, icon: IconName, title: string, tone: 'normal' | 'problem' = 'normal'): void {
  container.classList.add('gate-page')
  const hero = el('header', 'hero')
  const circle = el('span', tone === 'problem' ? 'welcome-icon problem' : 'welcome-icon')
  circle.append(renderIcon(icon, 'icon'))
  hero.append(circle, el('h1', undefined, title))
  container.append(hero)
}
