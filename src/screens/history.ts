// The list of logged workouts on the Progress page, grouped by day, newest
// first. Entries can be edited or deleted here.

import { el } from '../dom.ts'
import { describeEntry, formatDate } from '../format.ts'
import { deleteEntry } from '../storage.ts'
import type { Entry, Profile } from '../types.ts'
import { unitsOf } from '../units.ts'
import { createEntryEditor } from './edit-entry.ts'

export interface HistoryOptions {
  nameOf: (exerciseId: string) => string
  readOnly: boolean // true when looking at someone else's workouts: no Edit or Delete
  onPick?: (exerciseId: string) => void // tapping an exercise's name; leave out for plain names
  onChange: () => void // something was edited or deleted: redraw the page
}

export function renderHistoryList(
  container: HTMLElement,
  profile: Profile,
  entries: Entry[], // newest first
  { nameOf, readOnly, onPick, onChange }: HistoryOptions,
): void {
  const units = unitsOf(profile)
  let day = ''
  let list = el('ul', 'history-list')

  for (const entry of entries) {
    if (entry.date !== day) {
      day = entry.date
      list = el('ul', 'history-list')
      container.append(el('h3', 'history-day', formatDate(day)), list)
    }
    const item = el('li', 'history-item')
    const name = nameOf(entry.exerciseId)

    const title = el('div', 'history-title')
    if (onPick) {
      const pick = el('button', 'link-button', name)
      pick.type = 'button'
      pick.setAttribute('aria-label', `See progress for ${name}`)
      pick.addEventListener('click', () => onPick(entry.exerciseId))
      title.append(pick)
    } else {
      title.textContent = name
    }
    const text = el('div', 'history-text')
    text.append(title, el('div', 'history-details', describeEntry(entry, units)))
    if (entry.notes) text.append(el('div', 'history-notes', entry.notes))
    item.append(text)

    if (!readOnly) {
      const label = `${name} entry from ${formatDate(entry.date)}`

      // Edit swaps this entry for an inline form. Save or Cancel redraws the page.
      const edit = el('button', undefined, 'Edit')
      edit.setAttribute('aria-label', `Edit ${label}`)
      edit.addEventListener('click', () => {
        const editor = createEntryEditor(entry, name, profile, onChange)
        item.classList.add('editing')
        item.replaceChildren(editor)
        editor.querySelector('input')?.focus()
      })

      const remove = el('button', 'danger', 'Delete')
      remove.setAttribute('aria-label', `Delete ${label}`)
      remove.addEventListener('click', () => {
        if (!confirm('Delete this entry? This cannot be undone.')) return
        deleteEntry(entry.id)
        onChange()
      })

      const actions = el('div', 'entry-actions')
      actions.append(edit, remove)
      item.append(actions)
    }
    list.append(item)
  }
}
