// The list of logged workouts on the Progress page: this month's dates, then
// earlier months, then earlier years. Tap a year for its months, a month for its
// dates, and a date for what was done. Entries can be edited or deleted here.

import { groupDays, todayLocal, type MonthOfDays } from '../dates.ts'
import { el } from '../dom.ts'
import { describeDaysAgo, describeEntry, formatDate } from '../format.ts'
import { renderIcon, renderTypeBadge, type IconName } from '../icons.ts'
import { deleteEntry } from '../storage.ts'
import type { Entry, Profile } from '../types.ts'
import { unitsOf } from '../units.ts'
import { createEntryEditor } from './edit-entry.ts'

export interface HistoryOptions {
  nameOf: (exerciseId: string) => string
  bests: Set<string> // ids of the entries that beat a personal best
  // What is open: dates (2026-12-29), months (2026-11) and years (2025). Kept up to
  // date as they are tapped.
  open: Set<string>
  onPick?: (exerciseId: string) => void // tapping an exercise's name; leave out for plain names
  onChange: () => void // something was edited or deleted: redraw the page
}

function iconOnlyButton(icon: IconName, label: string, className: string): HTMLButtonElement {
  const button = el('button', className)
  button.type = 'button'
  button.append(renderIcon(icon, 'icon'))
  button.setAttribute('aria-label', label)
  return button
}

export function renderHistoryList(
  container: HTMLElement,
  profile: Profile,
  entries: Entry[], // newest first
  { nameOf, bests, open, onPick, onChange }: HistoryOptions,
): void {
  const units = unitsOf(profile)
  const today = todayLocal()
  const byDay = new Map<string, Entry[]>()
  for (const entry of entries) byDay.set(entry.date, [...(byDay.get(entry.date) ?? []), entry])

  const { thisMonth, months, years } = groupDays([...byDay.keys()], today)
  const wrapper = el('div', 'day-cards')
  wrapper.append(
    ...thisMonth.map(renderDay),
    ...months.map(renderMonth),
    ...years.map(({ year, months }) => renderPeriod(year, year, months.flatMap((m) => m.days).length, () => months.map(renderMonth))),
  )
  container.append(wrapper)

  // Something that opens when tapped, and is still open after a redraw.
  function remember(details: HTMLDetailsElement, key: string): void {
    details.open = open.has(key)
    details.addEventListener('toggle', () => {
      if (details.open) open.add(key)
      else open.delete(key)
    })
  }

  // A month or a year. What is inside is only made once it is opened, so years of
  // workouts don't slow the page down.
  function renderPeriod(key: string, title: string, dayCount: number, contents: () => HTMLElement[]): HTMLElement {
    const period = el('details', 'period')
    const summary = el('summary')
    const text = el('div', 'day-text')
    text.append(el('h3', undefined, title), el('span', 'group-count', `${dayCount} ${dayCount === 1 ? 'day' : 'days'} trained`))
    summary.append(renderIcon('calendar', 'icon'), text)
    const body = el('div', 'day-cards period-body')
    period.append(summary, body)
    remember(period, key)
    const fill = (): void => {
      if (period.open && !body.hasChildNodes()) body.append(...contents())
    }
    fill()
    period.addEventListener('toggle', fill)
    return period
  }

  function renderMonth({ month, days }: MonthOfDays): HTMLElement {
    const [year, number] = month.split('-').map(Number)
    const title = new Date(year, number - 1, 1).toLocaleDateString(undefined, { month: 'long', year: 'numeric' })
    return renderPeriod(month, title, days.length, () => days.map(renderDay))
  }

  function renderDay(day: string): HTMLElement {
    const done = byDay.get(day) ?? []
    const card = el('details', 'card flush day-card')
    remember(card, day)

    const date = formatDate(day)
    const ago = describeDaysAgo(day, today)
    const count = new Set(done.map((e) => e.exerciseId)).size
    const summary = el('summary')
    const text = el('div', 'day-text')
    const details: string[] = []
    if (ago !== date) details.push(ago)
    if (onPick) details.push(`${count} ${count === 1 ? 'exercise' : 'exercises'}`) // always 1 on an exercise's own page
    text.append(el('h3', undefined, date))
    if (details.length > 0) text.append(el('span', 'group-count', details.join(' · ')))
    summary.append(text)
    if (done.some((e) => bests.has(e.id))) summary.append(el('span', 'new-best', 'New best'))

    const list = el('ul', 'day-entries')
    list.append(...done.map(renderEntry))
    card.append(summary, list)
    return card
  }

  function renderEntry(entry: Entry): HTMLLIElement {
    const item = el('li', 'day-entry')
    const name = nameOf(entry.exerciseId)

    const title = el('div', 'history-title')
    if (onPick) {
      const pick = el('button', 'entry-name', name)
      pick.type = 'button'
      pick.setAttribute('aria-label', `See progress for ${name}`)
      pick.addEventListener('click', () => onPick(entry.exerciseId))
      title.append(pick)
    } else {
      title.append(el('span', undefined, name))
    }
    if (bests.has(entry.id)) title.append(el('span', 'new-best', 'New best'))
    const text = el('div', 'history-text')
    text.append(title, el('div', 'history-details', describeEntry(entry, units)))
    if (entry.notes) text.append(el('div', 'history-notes', entry.notes))

    const label = `${name} entry from ${formatDate(entry.date)}`

    // Edit swaps this entry for an inline form. Save or Cancel redraws the page.
    const edit = iconOnlyButton('pencil', `Edit ${label}`, 'row-settings')
    edit.addEventListener('click', () => {
      const editor = createEntryEditor(entry, name, profile, onChange)
      item.classList.add('editing')
      item.replaceChildren(editor)
      editor.querySelector('input')?.focus()
    })

    const remove = iconOnlyButton('trash', `Delete ${label}`, 'row-settings remove')
    remove.addEventListener('click', () => {
      if (!confirm(`Delete ${label}? This cannot be undone.`)) return
      deleteEntry(entry.id)
      onChange()
    })

    item.append(renderTypeBadge(entry.type), text, edit, remove)
    return item
  }
}
