// Log a workout: pick an exercise, and the form changes to match its type.
//   Cardio  -> distance, time, difficulty
//   Weights -> weight, reps, sets

import { todayLocal } from '../dates.ts'
import { el } from '../dom.ts'
import { describeEntry } from '../format.ts'
import { addEntry, getEntries, getExercises } from '../storage.ts'
import { MAX_NOTES_LENGTH, type Exercise, type Profile } from '../types.ts'
import { unitsOf } from '../units.ts'
import { buildEntryFields, type EntryValues } from './entry-fields.ts'
import { renderRestTimer } from './rest-timer.ts'
import { renderTemplateStarters } from './templates.ts'

export function renderLog(container: HTMLElement, profile: Profile): void {
  container.replaceChildren()
  container.append(el('h1', undefined, 'Log a workout'))
  renderRestTimer(container)
  renderTemplateStarters(container, profile)

  const exercises = getExercises()
  const units = unitsOf(profile)
  const form = el('form', 'card flush')
  form.noValidate = true // we show our own friendly error messages instead

  // --- Exercise picker, grouped by type ---
  const exerciseSelect = el('select')
  exerciseSelect.setAttribute('aria-label', 'Exercise')
  for (const [title, type] of [['Cardio', 'cardio'], ['Weights', 'weights']] as const) {
    const group = el('optgroup')
    group.label = title
    for (const e of exercises.filter((x) => x.type === type).sort((a, b) => a.name.localeCompare(b.name))) {
      const option = el('option', undefined, e.name)
      option.value = e.id
      group.append(option)
    }
    exerciseSelect.append(group)
  }
  const exerciseField = el('label', 'field')
  exerciseField.append(el('span', undefined, 'Exercise'), exerciseSelect)

  // --- Date ---
  const dateInput = el('input')
  dateInput.type = 'date'
  dateInput.value = todayLocal()
  dateInput.max = todayLocal()
  dateInput.required = true
  const dateField = el('label', 'field')
  dateField.append(el('span', undefined, 'Date'), dateInput)

  // --- The part of the form that changes with the exercise type ---
  const fieldsArea = el('div', 'fields')
  const hint = el('p', 'hint')
  const message = el('p', 'error')
  message.setAttribute('role', 'alert')
  const success = el('p', 'success')
  success.setAttribute('role', 'status')

  // Set whenever the fields are rebuilt: reads and checks the boxes on Save.
  let readValues: () => EntryValues | string

  function selectedExercise(): Exercise {
    return exercises.find((e) => e.id === exerciseSelect.value)!
  }

  function buildFields(): void {
    const exercise = selectedExercise()

    // "Last time" hint (getEntries is newest first)
    const last = getEntries(profile.id).find((e) => e.exerciseId === exercise.id)
    hint.textContent = last ? `Last time (${last.date}): ${describeEntry(last, units)}` : 'First time logging this one - good luck!'

    const fields = buildEntryFields(exercise.type, units)
    fieldsArea.replaceChildren(...fields.elements)
    readValues = fields.read
  }

  exerciseSelect.addEventListener('change', () => {
    message.textContent = ''
    success.textContent = ''
    buildFields()
  })

  // --- Optional notes ---
  const notesInput = el('textarea')
  notesInput.maxLength = MAX_NOTES_LENGTH
  notesInput.rows = 2
  notesInput.placeholder = 'e.g. felt strong, shoulder a bit tight'
  const notesField = el('label', 'field')
  notesField.append(el('span', undefined, 'Notes (optional)'), notesInput)

  const submit = el('button', 'primary', 'Save workout')
  submit.type = 'submit'

  form.addEventListener('submit', (event) => {
    event.preventDefault()
    success.textContent = ''

    if (!dateInput.value) {
      message.textContent = 'Pick a date.'
      return
    }
    if (dateInput.value > todayLocal()) {
      message.textContent = "The date can't be in the future."
      return
    }

    const values = readValues()
    if (typeof values === 'string') {
      message.textContent = values // a problem to show
      return
    }

    message.textContent = ''
    const notes = notesInput.value.trim()
    addEntry({
      ...values,
      profileId: profile.id,
      exerciseId: exerciseSelect.value,
      date: dateInput.value,
      ...(notes ? { notes } : {}), // only store a note if there is one
    })

    notesInput.value = ''
    success.textContent = `Saved ${selectedExercise().name}!`
    buildFields() // clears the numbers, and refreshes the "last time" hint
  })

  buildFields()
  form.append(exerciseField, dateField, hint, fieldsArea, notesField, message, success, submit)
  container.append(form)
}
