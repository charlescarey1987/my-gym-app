// The inline editor shown inside a workout on the Progress page when you press "Edit".
// You can change the date, the numbers and the note. The exercise itself can't
// be changed (if you picked the wrong one, delete the entry and log it again).

import { todayLocal } from '../dates.ts'
import { el } from '../dom.ts'
import { updateEntry } from '../storage.ts'
import { MAX_NOTES_LENGTH, type Entry, type Profile } from '../types.ts'
import { unitsOf } from '../units.ts'
import { buildEntryFields } from './entry-fields.ts'

// `onDone` runs after Save or Cancel so the caller can redraw the list.
export function createEntryEditor(
  entry: Entry,
  exerciseName: string,
  profile: Profile,
  onDone: () => void,
): HTMLFormElement {
  const form = el('form', 'edit-form')
  form.noValidate = true // we show our own friendly error messages instead
  form.append(el('div', 'history-title', `Edit ${exerciseName}`))

  const dateInput = el('input')
  dateInput.type = 'date'
  dateInput.value = entry.date
  dateInput.max = todayLocal()
  dateInput.required = true
  const dateField = el('label', 'field')
  dateField.append(el('span', undefined, 'Date'), dateInput)

  const fields = buildEntryFields(entry.type, unitsOf(profile), entry)
  const fieldsArea = el('div', 'fields')
  fieldsArea.append(...fields.elements)

  const notesInput = el('textarea')
  notesInput.maxLength = MAX_NOTES_LENGTH
  notesInput.rows = 2
  notesInput.value = entry.notes ?? ''
  const notesField = el('label', 'field')
  notesField.append(el('span', undefined, 'Notes (optional)'), notesInput)

  const message = el('p', 'error')
  message.setAttribute('role', 'alert')

  const save = el('button', 'primary', 'Save changes')
  save.type = 'submit'
  const cancel = el('button', undefined, 'Cancel')
  cancel.type = 'button'
  cancel.addEventListener('click', onDone)
  const actions = el('div', 'button-row')
  actions.append(cancel, save)

  form.addEventListener('submit', (event) => {
    event.preventDefault()

    if (!dateInput.value) {
      message.textContent = 'Pick a date.'
      return
    }
    if (dateInput.value > todayLocal()) {
      message.textContent = "The date can't be in the future."
      return
    }
    const values = fields.read()
    if (typeof values === 'string') {
      message.textContent = values
      return
    }

    // The values always match the entry's own type, because the boxes were
    // built from it, so this combination is safe.
    const updated = { ...entry, ...values, date: dateInput.value } as Entry
    // All sets are now the same: drop the old list.
    if (updated.type === 'weights' && !('setDetails' in values)) delete updated.setDetails
    if (updated.type === 'bodyweight' && !('setReps' in values)) delete updated.setReps
    const notes = notesInput.value.trim()
    if (notes) updated.notes = notes
    else delete updated.notes

    updateEntry(updated)
    onDone()
  })

  form.append(dateField, fieldsArea, notesField, message, actions)
  return form
}
