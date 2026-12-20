// The Home screen: a quick summary, your personal bests and your latest workouts.

import { daysAgo } from '../dates.ts'
import { el } from '../dom.ts'
import { describeEntry, formatDate } from '../format.ts'
import { navigate } from '../router.ts'
import { daysTrained, personalBests, type PersonalBest } from '../stats.ts'
import { getEntries, getExercises } from '../storage.ts'
import type { Profile } from '../types.ts'
import { formatDistance, formatPaceWithUnit, formatWeight, unitsOf, type Units } from '../units.ts'
import { renderBackupCard } from './backup.ts'
import { renderSettingsCard } from './settings.ts'

const RECENT_COUNT = 5

function statTile(label: string, value: string): HTMLElement {
  const tile = el('div', 'stat')
  tile.append(el('div', 'stat-value', value), el('div', 'stat-label', label))
  return tile
}

// One line of a personal best, e.g. "Heaviest   80 kg   Sat, 5 Dec 2026"
function bestLine(label: string, value: string, date: string): HTMLElement {
  const line = el('div', 'pb-line')
  line.append(el('span', 'pb-label', label), el('span', 'pb-value', value), el('span', 'pb-date', formatDate(date)))
  return line
}

function renderBest(best: PersonalBest, name: string, units: Units): HTMLLIElement {
  const item = el('li', 'pb-item')
  item.append(el('div', 'pb-name', name))
  if (best.type === 'weights') {
    item.append(bestLine('Heaviest', formatWeight(best.heaviestKg, units.weight), best.heaviestDate))
  } else {
    item.append(
      bestLine('Longest', formatDistance(best.longestKm, units.distance), best.longestDate),
      bestLine('Fastest', formatPaceWithUnit(best.fastestPace, units.distance), best.fastestDate),
    )
  }
  return item
}

export function renderHome(
  container: HTMLElement,
  profile: Profile,
  onSwitchProfile: () => void,
  onDataChanged: () => void,
): void {
  container.append(el('h1', undefined, `Hi, ${profile.name}!`))

  const entries = getEntries(profile.id) // newest first
  const units = unitsOf(profile)
  const exercises = getExercises()
  const nameOf = (id: string): string => exercises.find((e) => e.id === id)?.name ?? 'Unknown exercise'

  if (entries.length === 0) {
    container.append(el('p', 'hint', 'No workouts yet. Log your first one and your summary and personal bests will show up here.'))
    const start = el('button', 'primary', 'Log your first workout')
    start.addEventListener('click', () => navigate('log'))
    container.append(start)
  } else {
    // --- Summary tiles ---
    const stats = el('div', 'stats')
    stats.append(
      statTile('Days trained this week', String(daysTrained(entries, daysAgo(6)))),
      statTile('Days trained in total', String(daysTrained(entries))),
    )
    container.append(stats)

    // --- Personal bests ---
    const bests = personalBests(entries).sort((a, b) => nameOf(a.exerciseId).localeCompare(nameOf(b.exerciseId)))
    const bestsCard = el('section', 'card flush')
    bestsCard.append(el('h2', undefined, 'Personal bests'))
    const bestList = el('ul', 'pb-list')
    for (const best of bests) bestList.append(renderBest(best, nameOf(best.exerciseId), units))
    bestsCard.append(bestList)
    container.append(bestsCard)

    // --- Recent workouts ---
    const recentHeading = el('h2', 'section-title', 'Recent workouts')
    container.append(recentHeading)
    const recent = el('ul', 'history-list')
    for (const entry of entries.slice(0, RECENT_COUNT)) {
      const item = el('li', 'history-item')
      const text = el('div', 'history-text')
      text.append(
        el('div', 'history-title', nameOf(entry.exerciseId)),
        el('div', 'history-details', describeEntry(entry, units)),
        el('div', 'history-date', formatDate(entry.date)),
      )
      if (entry.notes) text.append(el('div', 'history-notes', entry.notes))
      item.append(text)
      recent.append(item)
    }
    container.append(recent)

    if (entries.length > RECENT_COUNT) {
      const seeAll = el('button', 'see-all', 'See all in History')
      seeAll.addEventListener('click', () => navigate('history'))
      container.append(seeAll)
    }
  }

  const switchButton = el('button', 'switch', 'Switch profile')
  switchButton.addEventListener('click', onSwitchProfile)
  container.append(switchButton)

  renderSettingsCard(container, profile, onDataChanged)
  renderBackupCard(container, onDataChanged)
}
