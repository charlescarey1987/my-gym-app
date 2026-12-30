// The "Saved!" card that takes the place of the form after saving a workout or a
// single exercise: a big tick, the totals, and any personal bests you beat.

import { confetti, countUp } from '../animate.ts'
import { el } from '../dom.ts'
import { renderIcon } from '../icons.ts'
import type { NewBest } from '../stats.ts'
import type { Units } from '../units.ts'
import { renderNewBests } from './new-bests.ts'

interface SavedCardOptions {
  title: string
  lines: string[] // small print under the title
  numbers: [value: number, label: string][]
  bests: NewBest[]
  nameOf: (exerciseId: string) => string
  units: Units
  buttons: HTMLButtonElement[]
}

// Puts the card after `heading`, so it is the first thing you see, and celebrates.
export function showSavedCard(heading: HTMLElement, { title, lines, numbers, bests, nameOf, units, buttons }: SavedCardOptions): void {
  const card = el('section', 'card spaced workout-done')
  const tick = el('span', 'done-tick')
  tick.append(renderIcon('check', 'icon'))
  const text = el('div')
  text.setAttribute('role', 'status')
  text.append(el('h2', undefined, title), ...lines.map((line) => el('p', 'hint', line)))
  card.append(tick, text)

  if (numbers.length > 0) {
    const row = el('div', 'done-numbers')
    for (const [value, label] of numbers) {
      const item = el('div')
      item.append(el('div', 'stat-value count-up', value.toLocaleString()), el('div', 'stat-label', label))
      row.append(item)
    }
    card.append(row)
  }
  if (bests.length > 0) card.append(renderNewBests(bests, nameOf, units))

  const row = el('div', 'button-row')
  row.append(...buttons)
  card.append(row)
  heading.after(card)
  window.scrollTo(0, 0)
  countUp(card)
  if (bests.length > 0) confetti()
}
