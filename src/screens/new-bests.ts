// The list of personal bests you have just beaten, shown after saving.

import { el } from '../dom.ts'
import { renderIcon } from '../icons.ts'
import type { NewBest } from '../stats.ts'
import { formatDistance, formatPaceWithUnit, formatWeight, type Units } from '../units.ts'

function describe(best: NewBest, units: Units): [label: string, value: string, previous: string] {
  const show = (value: number): string =>
    best.kind === 'heaviest'
      ? formatWeight(value, units.weight)
      : best.kind === 'reps'
        ? `${value} reps`
        : best.kind === 'longest'
          ? formatDistance(value, units.distance)
          : formatPaceWithUnit(value, units.distance)
  const label = { heaviest: 'Heaviest', reps: 'Most reps', longest: 'Longest', fastest: 'Fastest' }[best.kind]
  return [label, show(best.value), show(best.previous)]
}

export function renderNewBests(bests: NewBest[], nameOf: (exerciseId: string) => string, units: Units): HTMLElement {
  const box = el('div', 'new-bests')
  const title = el('div', 'new-bests-title')
  title.append(renderIcon('trophy', 'icon'), el('span', undefined, bests.length === 1 ? 'New personal best!' : `${bests.length} new personal bests!`))
  const list = el('ul')
  for (const best of bests) {
    const [label, value, previous] = describe(best, units)
    const item = el('li')
    item.append(
      el('span', 'new-bests-name', nameOf(best.exerciseId)),
      el('span', undefined, `${label} ${value}`),
      el('span', 'new-bests-was', `was ${previous}`),
    )
    list.append(item)
  }
  box.append(title, list)
  return box
}
