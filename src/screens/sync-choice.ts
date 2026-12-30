// Shown once, the first time a device that already has its own workouts signs
// in to a household that also has data online: keep both, or use the online copy.

import { el } from '../dom.ts'
import { chooseInitial } from '../sync.ts'
import { renderGateHero } from './gate-hero.ts'

export function renderSyncChoice(container: HTMLElement): void {
  container.replaceChildren()
  renderGateHero(container, 'cloud', 'Data on both sides')
  const card = el('section', 'card flush')
  card.append(
    el('p', undefined, 'This device has its own profiles and workouts, and your online account already has data too.'),
    el('p', 'hint', 'Merge keeps everything from both. If you made the same profile on each, you will see it twice and can delete one. Use online copy replaces what is on this device with your online data.'),
  )
  const merge = el('button', 'primary', 'Merge both (recommended)')
  const cloud = el('button', undefined, 'Use online copy, discard this device’s data')
  for (const [button, choice] of [[merge, 'merge'], [cloud, 'cloud']] as const) {
    button.addEventListener('click', () => {
      merge.disabled = cloud.disabled = true
      void chooseInitial(choice)
    })
  }
  card.append(merge, cloud)
  container.append(card)
}
