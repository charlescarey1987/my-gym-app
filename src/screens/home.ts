// The Home screen: a quick summary and your personal bests.

import { daysAgo } from '../dates.ts'
import { el } from '../dom.ts'
import { formatDate } from '../format.ts'
import { navigate } from '../router.ts'
import { daysTrained, personalBests, type PersonalBest } from '../stats.ts'
import { getEntries, getExercises, getProfiles } from '../storage.ts'
import type { Profile } from '../types.ts'
import { formatDistance, formatPaceWithUnit, formatWeight, unitsOf, type Units } from '../units.ts'
import { renderAvatar } from './avatar.ts'
import { renderBackupCard } from './backup.ts'
import { renderSignOut } from './sign-out.ts'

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
  } else if (best.type === 'bodyweight') {
    item.append(bestLine('Most reps', `${best.mostReps} reps`, best.mostRepsDate))
  } else {
    item.append(
      bestLine('Longest', formatDistance(best.longestKm, units.distance), best.longestDate),
      bestLine('Fastest', formatPaceWithUnit(best.fastestPace, units.distance), best.fastestDate),
    )
  }
  return item
}

// The summary tiles and personal bests for a profile (also used, read-only,
// when viewing another profile).
export function renderSummary(container: HTMLElement, profile: Profile): void {
  const entries = getEntries(profile.id) // newest first
  const units = unitsOf(profile)
  const exercises = getExercises()
  const nameOf = (id: string): string => exercises.find((e) => e.id === id)?.name ?? 'Unknown exercise'

  if (entries.length === 0) {
    container.append(el('p', 'hint', 'No workouts yet.'))
    return
  }
  const stats = el('div', 'stats')
  stats.append(
    statTile('Days trained this week', String(daysTrained(entries, daysAgo(6)))),
    statTile('Days trained in total', String(daysTrained(entries))),
  )
  container.append(stats)

  const bests = personalBests(entries).sort((a, b) => nameOf(a.exerciseId).localeCompare(nameOf(b.exerciseId)))
  const bestsCard = el('section', 'card flush')
  bestsCard.append(el('h2', undefined, 'Personal bests'))
  const bestList = el('ul', 'pb-list')
  for (const best of bests) bestList.append(renderBest(best, nameOf(best.exerciseId), units))
  bestsCard.append(bestList)
  container.append(bestsCard)
}

export function renderHome(
  container: HTMLElement,
  profile: Profile,
  onSwitchProfile: () => void,
  onDataChanged: () => void,
): void {
  const heading = el('div', 'home-heading')
  heading.append(renderAvatar(profile, 'medium'), el('h1', undefined, `Hi, ${profile.name}!`))
  container.append(heading)

  const entries = getEntries(profile.id) // newest first

  if (entries.length === 0) {
    container.append(el('p', 'hint', 'No workouts yet. Log your first one and your summary and personal bests will show up here.'))
    const start = el('button', 'primary', 'Log your first workout')
    start.addEventListener('click', () => navigate('log'))
    container.append(start)
  } else {
    renderSummary(container, profile)

    // --- Straight to logging ---
    const go = el('button', 'primary go', "Let's Go!")
    go.addEventListener('click', () => navigate('log'))
    container.append(go)
  }

  // Other profiles that have sharing on: tap to look (read-only).
  const others = getProfiles().filter((p) => p.id !== profile.id && p.shared !== false)
  if (others.length > 0) {
    const card = el('section', 'card')
    card.append(el('h2', undefined, 'Household'), el('p', 'hint', 'Profiles that are shared with you (view only).'))
    const list = el('ul', 'profile-list')
    for (const other of others) {
      const item = el('li', 'profile-item')
      const view = el('button', 'profile-choose')
      view.append(renderAvatar(other, 'medium'), el('span', 'profile-name', other.name))
      view.addEventListener('click', () => navigate('view', other.id))
      item.append(view)
      list.append(item)
    }
    card.append(list)
    container.append(card)
  }

  const switchButton = el('button', 'switch', 'Switch profile')
  switchButton.addEventListener('click', onSwitchProfile)
  container.append(switchButton)

  renderBackupCard(container, onDataChanged)

  const settingsButton = el('button', 'switch', '⚙️ Settings')
  settingsButton.addEventListener('click', () => navigate('settings'))
  container.append(settingsButton)

  renderSignOut(container)
}
