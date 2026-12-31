// The Home screen: a quick summary and your personal bests.

import { isAdmin } from '../access.ts'
import { countUp, reducedMotion } from '../animate.ts'
import { daysAgo, todayLocal, weekOf } from '../dates.ts'
import { el } from '../dom.ts'
import { describeEntry, formatDate } from '../format.ts'
import { iconButton, iconHeading, renderIcon, renderTypeBadge, type IconName } from '../icons.ts'
import { navigate } from '../router.ts'
import { bestDate, daysTrained, lastWorkout, personalBests, weekStreak, type PersonalBest } from '../stats.ts'
import { getEntries, getExercises, getTemplates } from '../storage.ts'
import type { Entry, Profile } from '../types.ts'
import { formatDistance, formatPaceWithUnit, formatWeight, unitsOf, type Units } from '../units.ts'
import { renderAvatar } from './avatar.ts'
import { renderSignOut } from './sign-out.ts'
import { renderTemplateItem } from './templates.ts'

function statTile(icon: IconName, label: string, value: number): HTMLElement {
  const tile = el('div', 'week-stat')
  const text = el('div')
  text.append(el('div', 'stat-value count-up', String(value)), el('div', 'stat-label', label))
  tile.append(renderIcon(icon, `icon ${icon}`), text)
  return tile
}

// "This week": a circle for each day, ticked if you trained, with your streak
// and total underneath.
function renderWeek(entries: Entry[]): HTMLElement {
  const today = todayLocal()
  const days = weekOf()
  const trained = new Set(entries.map((e) => e.date))
  const count = days.filter((day) => trained.has(day)).length

  const card = el('section', 'card flush week-card')
  const head = el('div', 'week-head')
  head.append(iconHeading('calendar', 'This week'), el('span', 'week-count', `${count} ${count === 1 ? 'day' : 'days'} trained`))

  const strip = el('div', 'week-strip')
  strip.setAttribute('aria-hidden', 'true') // the count above says the same in words
  for (const [i, day] of days.entries()) {
    const column = el('div', day === today ? 'week-day today' : 'week-day')
    const circle = el('span', trained.has(day) ? 'week-circle done' : 'week-circle')
    circle.style.setProperty('--i', String(i))
    if (trained.has(day)) circle.append(renderIcon('check', 'icon'))
    column.append(circle, el('span', undefined, ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'][i]))
    strip.append(column)
  }

  const streak = weekStreak(entries)
  const stats = el('div', 'week-stats')
  stats.append(
    statTile('flame', streak === 1 ? 'week streak' : 'weeks in a row', streak),
    statTile('trophy', 'days trained in total', daysTrained(entries)),
  )
  card.append(head, strip, stats)
  return card
}

// The line under your name, e.g. "Last workout: 3 days ago".
function lastWorkoutText(entries: Entry[]): string {
  if (entries.length === 0) return "Let's get started"
  const date = entries[0].date
  if (date >= todayLocal()) return 'Workout done today. Nice work!'
  if (date === daysAgo(1)) return 'Last workout: yesterday'
  for (let days = 2; days < 7; days++) if (date === daysAgo(days)) return `Last workout: ${days} days ago`
  return `Last workout: ${formatDate(date)}`
}

// A best from the last 7 days that beat an earlier workout (the first time you
// do an exercise is always a best, so that doesn't count as new).
function isNewBest(best: PersonalBest, entries: Entry[]): boolean {
  const dates =
    best.type === 'weights' ? [best.heaviestDate] : best.type === 'bodyweight' ? [best.mostRepsDate] : [best.longestDate, best.fastestDate]
  return dates.some(
    (date) => date >= daysAgo(6) && entries.some((e) => e.exerciseId === best.exerciseId && e.date < date),
  )
}

// One line of a personal best, e.g. "Heaviest   80 kg   Sat, 5 Dec 2026"
function bestLine(label: string, value: string, date: string): HTMLElement {
  const line = el('div', 'pb-line')
  line.append(el('span', 'pb-label', label), el('span', 'pb-value', value), el('span', 'pb-date', formatDate(date)))
  return line
}

function renderBest(best: PersonalBest, name: string, units: Units, isNew: boolean): HTMLLIElement {
  const row = el('li', 'icon-row')
  const item = el('div', 'icon-row-text')
  row.append(renderTypeBadge(best.type), item)
  const title = el('div', 'pb-name', name)
  if (isNew) title.append(el('span', 'new-best', 'New best'))
  item.append(title)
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
  return row
}

// How many personal bests show before "Show all" is tapped, and whose list is open.
// Remembered so it doesn't close when Home is redrawn, e.g. after a sync.
const BESTS_SHOWN = 5
let bestsOpenFor: string | null = null

// The week card and personal bests, with `between` shown between the two.
// Only for a profile that has workouts.
function renderSummary(container: HTMLElement, profile: Profile, entries: Entry[], between: HTMLElement): void {
  const units = unitsOf(profile)
  const exercises = getExercises()
  const nameOf = (id: string): string => exercises.find((e) => e.id === id)?.name ?? 'Unknown exercise'

  container.append(renderWeek(entries), between)

  // The most recent bests first.
  const bests = personalBests(entries).sort(
    (a, b) => bestDate(b).localeCompare(bestDate(a)) || nameOf(a.exerciseId).localeCompare(nameOf(b.exerciseId)),
  )
  const bestsCard = el('section', 'card flush')
  bestsCard.append(iconHeading('trophy', 'Personal bests'))
  const bestList = el('ul', 'pb-list')
  const rows = bests.map((best) => renderBest(best, nameOf(best.exerciseId), units, isNewBest(best, entries)))
  bestList.append(...rows)
  bestsCard.append(bestList)
  if (rows.length > BESTS_SHOWN) {
    const more = el('button')
    more.type = 'button'
    const update = (): void => {
      const open = bestsOpenFor === profile.id
      for (const row of rows.slice(BESTS_SHOWN)) row.hidden = !open
      more.textContent = open ? 'Show fewer' : `Show all ${rows.length}`
      more.setAttribute('aria-expanded', String(open))
    }
    more.addEventListener('click', () => {
      const before = bestList.offsetHeight
      bestsOpenFor = bestsOpenFor === profile.id ? null : profile.id
      update()
      if (reducedMotion()) return
      bestList.animate(
        [{ height: `${before}px`, overflow: 'hidden' }, { height: `${bestList.offsetHeight}px`, overflow: 'hidden' }],
        { duration: 320, easing: 'cubic-bezier(0.2, 0.7, 0.3, 1)' },
      )
    })
    update()
    bestsCard.append(more)
  }
  container.append(bestsCard)
}

// "Last Pump": every exercise done on the most recent workout date.
function renderLastPump(container: HTMLElement, profile: Profile, entries: Entry[]): void {
  const last = lastWorkout(entries)
  if (!last) return
  const units = unitsOf(profile)
  const exercises = getExercises()

  const card = el('section', 'card')
  card.append(iconHeading('bolt', 'Last Pump'), el('p', 'hint', formatDate(last.date)))
  const list = el('ul', 'pb-list')
  for (const group of last.exercises) {
    const row = el('li', 'icon-row')
    const item = el('div', 'icon-row-text')
    row.append(renderTypeBadge(group[0].type), item)
    const name = exercises.find((e) => e.id === group[0].exerciseId)?.name ?? 'Unknown exercise'
    item.append(el('div', 'pb-name', name))
    for (const entry of group) item.append(el('div', 'history-details', describeEntry(entry, units)))
    list.append(row)
  }
  card.append(list)
  container.append(card)
}

// Whose "Exercise Plans" section is open. Remembered so it doesn't snap shut
// when Home is redrawn, e.g. after a sync.
let plansOpenFor: string | null = null

// "Exercise Plans": closed at first; tapping the heading shows the plans.
function renderPlans(profile: Profile): HTMLElement | null {
  const templates = getTemplates(profile.id)
  if (templates.length === 0) return null

  const section = el('details', 'card flush plans')
  section.open = plansOpenFor === profile.id
  section.addEventListener('toggle', () => {
    if (section.isConnected) plansOpenFor = section.open ? profile.id : null
  })
  const heading = el('summary')
  heading.append(iconHeading('clipboard', 'Exercise Plans'))
  const list = el('ul', 'exercise-list')
  for (const template of templates) list.append(renderTemplateItem(profile, template))
  section.append(heading, list)
  return section
}

// The main button, then the profile's exercise plans.
function beginButtons(main: HTMLButtonElement, profile: Profile): HTMLElement {
  const buttons = el('div', 'begin-buttons')
  buttons.append(main)
  const plans = renderPlans(profile)
  if (plans) buttons.append(plans)
  return buttons
}

export function renderHome(
  container: HTMLElement,
  profile: Profile,
  animate: boolean, // true when arriving on Home, false when it is only redrawn
): void {
  container.classList.add('home')
  const entries = getEntries(profile.id) // newest first

  // Tapping the picture or name opens this profile's settings.
  const heading = el('h1')
  const profileLink = el('button', 'home-heading profile-link')
  profileLink.title = 'Settings / Profile'
  const greeting = el('span', 'greeting')
  greeting.append(el('span', undefined, `Hi, ${profile.name}!`), el('span', 'greeting-note', lastWorkoutText(entries)))
  profileLink.append(renderAvatar(profile, 'large'), greeting)
  profileLink.addEventListener('click', () => navigate('settings'))
  heading.append(profileLink)
  container.append(heading)

  if (entries.length === 0) {
    const welcome = el('section', 'card flush welcome')
    const picture = el('span', 'welcome-icon')
    picture.append(renderIcon('dumbbell', 'icon'))
    welcome.append(picture, el('p', 'hint', 'No workouts yet. Log your first one and your summary and personal bests will show up here.'))
    container.append(welcome)
    const start = iconButton('primary go', 'dumbbell', 'Log your first workout')
    start.addEventListener('click', () => navigate('exercises'))
    container.append(beginButtons(start, profile))
  } else {
    const go = iconButton('primary go', 'dumbbell', 'Begin Workout')
    go.addEventListener('click', () => navigate('exercises'))
    renderSummary(container, profile, entries, beginButtons(go, profile))
    renderLastPump(container, profile, entries)
  }

  const settingsButton = iconButton('switch', 'settings', 'Settings / Profile')
  settingsButton.addEventListener('click', () => navigate('settings'))
  container.append(settingsButton)

  if (isAdmin()) {
    const adminButton = iconButton('switch', 'shield', 'Administrator')
    adminButton.addEventListener('click', () => navigate('admin'))
    container.append(adminButton)
  }

  renderSignOut(container)
  if (animate) countUp(container)
}
