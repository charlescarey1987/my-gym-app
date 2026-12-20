// Doing a workout from a template: every exercise on one screen, pre-filled
// from your last session. Change what was different, skip what you didn't do,
// and save them all at once.

import { todayLocal } from '../dates.ts'
import { el } from '../dom.ts'
import { describeEntry, formatDate } from '../format.ts'
import { navigate } from '../router.ts'
import { addEntry, getEntries, getExercises, getTemplates } from '../storage.ts'
import { MAX_NOTES_LENGTH, type Entry, type Exercise, type Profile } from '../types.ts'
import { unitsOf, type Units } from '../units.ts'
import { buildEntryFields, type EntryFields } from './entry-fields.ts'
import { renderRestTimer } from './rest-timer.ts'

interface Section {
  exercise: Exercise
  element: HTMLElement
  skip: HTMLInputElement
  fields: EntryFields
  notes: HTMLTextAreaElement
}

// One exercise's block: its name, a Skip box, last time's result, and the inputs.
function buildSection(exercise: Exercise, last: Entry | undefined, units: Units): Section {
  const element = el('section', 'workout-item')

  const head = el('div', 'workout-item-head')
  const skip = el('input')
  skip.type = 'checkbox'
  const skipLabel = el('label', 'skip-toggle')
  skipLabel.append(skip, el('span', undefined, 'Skip'))
  head.append(el('h2', undefined, exercise.name), skipLabel)

  // Filled in from the last time you did this exercise (empty if it's your first).
  const fields = buildEntryFields(exercise.type, units, last)

  const notes = el('textarea')
  notes.maxLength = MAX_NOTES_LENGTH
  notes.rows = 1
  notes.placeholder = 'Notes (optional)'
  notes.setAttribute('aria-label', `Notes for ${exercise.name}`)

  // A disabled fieldset switches off everything inside it, which is how Skip works.
  const body = el('fieldset', 'workout-item-body')
  body.append(...fields.elements, notes)

  skip.addEventListener('change', () => {
    body.disabled = skip.checked
    element.classList.toggle('skipped', skip.checked)
  })

  const hint = el('p', 'hint', last ? `Last time (${formatDate(last.date)}): ${describeEntry(last, units)}` : 'First time - nothing to fill in yet.')
  element.append(head, hint, body)

  return { exercise, element, skip, fields, notes }
}

export function renderWorkout(container: HTMLElement, profile: Profile, templateId: string | null): void {
  container.replaceChildren()

  const template = getTemplates(profile.id).find((t) => t.id === templateId)
  if (!template) {
    container.append(el('h1', undefined, 'Workout'))
    container.append(el('p', 'hint', "That template doesn't exist any more."))
    const back = el('button', 'primary', 'Go to my templates')
    back.addEventListener('click', () => navigate('exercises'))
    container.append(back)
    return
  }

  container.append(el('h1', undefined, template.name))
  renderRestTimer(container)

  const all = getExercises()
  const exercises = template.exerciseIds
    .map((id) => all.find((e) => e.id === id))
    .filter((e): e is Exercise => e !== undefined)
  const units = unitsOf(profile)
  const history = getEntries(profile.id) // newest first

  const form = el('form', 'card spaced')
  form.noValidate = true

  const dateInput = el('input')
  dateInput.type = 'date'
  dateInput.value = todayLocal()
  dateInput.max = todayLocal()
  dateInput.required = true
  const dateField = el('label', 'field')
  dateField.append(el('span', undefined, 'Date'), dateInput)

  const sections = exercises.map((exercise) =>
    buildSection(exercise, history.find((e) => e.exerciseId === exercise.id), units),
  )

  const message = el('p', 'error')
  message.setAttribute('role', 'alert')
  const save = el('button', 'primary', 'Save workout')
  save.type = 'submit'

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

    const chosen = sections.filter((s) => !s.skip.checked)
    if (chosen.length === 0) {
      message.textContent = 'Everything is skipped. Untick Skip on at least one exercise.'
      return
    }

    // Check every exercise before saving any, so a mistake never leaves a half-saved workout.
    const ready = []
    for (const section of chosen) {
      const values = section.fields.read()
      if (typeof values === 'string') {
        message.textContent = `${section.exercise.name}: ${values}`
        return
      }
      ready.push({ section, values, notes: section.notes.value.trim() })
    }

    message.textContent = ''
    for (const { section, values, notes } of ready) {
      addEntry({
        ...values,
        profileId: profile.id,
        exerciseId: section.exercise.id,
        date: dateInput.value,
        ...(notes ? { notes } : {}),
      })
    }

    showDone(ready.length, dateInput.value)
  })

  // After saving, replace the form with a summary (so it can't be saved twice by accident).
  function showDone(count: number, date: string): void {
    const done = el('section', 'card spaced')
    done.append(el('h2', undefined, 'Workout saved!'))
    done.append(el('p', undefined, `${count} ${count === 1 ? 'exercise' : 'exercises'} logged for ${formatDate(date)}.`))
    const row = el('div', 'button-row')
    const again = el('button', undefined, 'Do it again')
    again.addEventListener('click', () => renderWorkout(container, profile, template!.id))
    const view = el('button', 'primary', 'View history')
    view.addEventListener('click', () => navigate('history'))
    row.append(again, view)
    done.append(row)
    form.replaceWith(done)
  }

  if (exercises.length === 0) {
    container.append(el('p', 'hint', 'All the exercises in this template have been deleted. Edit the template on the Exercises tab.'))
    return
  }

  form.append(
    dateField,
    el('p', 'hint', 'Numbers are filled in from your last session. Change anything that was different, and tick Skip for exercises you did not do.'),
    ...sections.map((s) => s.element),
    message,
    save,
  )
  container.append(form)
}
