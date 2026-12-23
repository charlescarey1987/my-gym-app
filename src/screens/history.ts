// Everything the current profile has logged, newest first.
// You can filter by exercise, edit an entry, or delete a mistaken one.

import { el } from '../dom.ts'
import { describeEntry, formatDate } from '../format.ts'
import { deleteEntry, getEntries, getExercises } from '../storage.ts'
import type { Profile } from '../types.ts'
import { unitsOf } from '../units.ts'
import { createEntryEditor } from './edit-entry.ts'

const ALL = 'all'

export function renderHistory(
  container: HTMLElement,
  profile: Profile,
  selectedExerciseId: string = ALL,
  readOnly = false, // true when looking at someone else's history: no Edit or Delete
): void {
  container.replaceChildren()
  container.append(el('h1', undefined, 'History'))

  const allEntries = getEntries(profile.id)
  const units = unitsOf(profile)
  const exercises = getExercises()
  const nameOf = (id: string): string => exercises.find((e) => e.id === id)?.name ?? 'Unknown exercise'

  if (allEntries.length === 0) {
    container.append(el('p', 'hint', 'Nothing logged yet. Head to the Exercises tab and tap an exercise to add your first workout.'))
    return
  }

  // --- Filter: only exercises you've actually logged ---
  const loggedIds = [...new Set(allEntries.map((e) => e.exerciseId))].sort((a, b) =>
    nameOf(a).localeCompare(nameOf(b)),
  )
  // If the remembered filter no longer applies, fall back to "all".
  const filterId = loggedIds.includes(selectedExerciseId) ? selectedExerciseId : ALL

  const filter = el('select')
  filter.setAttribute('aria-label', 'Filter by exercise')
  const allOption = el('option', undefined, 'All exercises')
  allOption.value = ALL
  filter.append(allOption)
  for (const id of loggedIds) {
    const option = el('option', undefined, nameOf(id))
    option.value = id
    filter.append(option)
  }
  filter.value = filterId
  filter.addEventListener('change', () => renderHistory(container, profile, filter.value, readOnly))
  container.append(filter)

  // --- The entries ---
  const shown = filterId === ALL ? allEntries : allEntries.filter((e) => e.exerciseId === filterId)
  container.append(
    el('p', 'hint', `${shown.length} ${shown.length === 1 ? 'entry' : 'entries'}`),
  )

  const list = el('ul', 'history-list')
  for (const entry of shown) {
    const item = el('li', 'history-item')

    const text = el('div', 'history-text')
    text.append(
      el('div', 'history-title', nameOf(entry.exerciseId)),
      el('div', 'history-details', describeEntry(entry, units)),
      el('div', 'history-date', formatDate(entry.date)),
    )
    if (entry.notes) text.append(el('div', 'history-notes', entry.notes))

    const label = `${nameOf(entry.exerciseId)} entry from ${formatDate(entry.date)}`

    // Edit swaps this entry for an inline form. Save or Cancel redraws the list.
    const edit = el('button', undefined, 'Edit')
    edit.setAttribute('aria-label', `Edit ${label}`)
    edit.addEventListener('click', () => {
      const editor = createEntryEditor(entry, nameOf(entry.exerciseId), profile, () =>
        renderHistory(container, profile, filterId),
      )
      item.classList.add('editing')
      item.replaceChildren(editor)
      editor.querySelector('input')?.focus()
    })

    const remove = el('button', 'danger', 'Delete')
    remove.setAttribute('aria-label', `Delete ${label}`)
    remove.addEventListener('click', () => {
      if (!confirm('Delete this entry? This cannot be undone.')) return
      deleteEntry(entry.id)
      renderHistory(container, profile, filterId)
    })

    const actions = el('div', 'entry-actions')
    actions.append(edit, remove)

    item.append(text)
    if (!readOnly) item.append(actions)
    list.append(item)
  }
  container.append(list)
}
