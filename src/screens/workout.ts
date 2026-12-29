// Doing a workout from a template: every exercise on one screen, pre-filled
// from your last session. Change what was different, skip what you didn't do,
// and save them all at once.

import { todayLocal } from '../dates.ts'
import { el } from '../dom.ts'
import { describeEntry, formatDate } from '../format.ts'
import { navigate } from '../router.ts'
import { round2 } from '../stats.ts'
import { addEntry, getDraft, getEntries, getExercises, getTemplates, setDraft, type WorkoutDraft } from '../storage.ts'
import { MAX_NOTES_LENGTH, type Entry, type Exercise, type Profile } from '../types.ts'
import { kgToUnit, kmToUnit, unitsOf, unitToKg, unitToKm, type Units } from '../units.ts'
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

function readDraft(date: string, units: Units, sections: Section[]): WorkoutDraft {
  const exercises: WorkoutDraft['exercises'] = {}
  for (const s of sections) {
    exercises[s.exercise.id] = {
      values: s.fields.getTexts(),
      notes: s.notes.value,
      skipped: s.skip.checked,
    }
  }
  return { date, units, setBoxes: true, repsBoxes: true, exercises }
}

// Puts back what was typed before. An exercise added to the template since then
// has nothing saved and keeps its usual numbers.
function applyDraft(draft: WorkoutDraft, units: Units, sections: Section[]): void {
  for (const s of sections) {
    const saved = draft.exercises[s.exercise.id]
    if (!saved) continue
    let texts = saved.values
    // Typed before each set had its own boxes: [weight, reps, sets] -> that many sets.
    if (s.exercise.type === 'weights' && !draft.setBoxes) {
      const [weight = '', reps = '', sets = ''] = texts
      const count = Math.min(Math.max(Math.floor(Number(sets)) || 1, 1), 50)
      texts = Array.from({ length: count }, () => [weight, reps]).flat()
    }
    if (s.exercise.type === 'bodyweight' && !draft.repsBoxes) {
      const [reps = '', sets = ''] = texts
      texts = Array<string>(Math.min(Math.max(Math.floor(Number(sets)) || 1, 1), 50)).fill(reps)
    }
    // Convert weights and distances if the person has switched units since typing them.
    texts = texts.map((text, i) => {
      if (text === '') return text
      if (s.exercise.type === 'weights' && i % 2 === 0 && draft.units.weight !== units.weight) {
        return String(round2(kgToUnit(unitToKg(Number(text), draft.units.weight), units.weight)))
      }
      if (s.exercise.type === 'cardio' && i === 0 && draft.units.distance !== units.distance) {
        return String(round2(kmToUnit(unitToKm(Number(text), draft.units.distance), units.distance)))
      }
      return text
    })
    s.fields.setTexts(texts)
    s.notes.value = saved.notes
    if (saved.skipped) {
      s.skip.checked = true
      s.skip.dispatchEvent(new Event('change')) // greys the exercise out
    }
  }
}

export function renderWorkout(container: HTMLElement, profile: Profile, templateId: string | null): void {
  container.replaceChildren()

  const template = getTemplates(profile.id).find((t) => t.id === templateId)
  if (!template) {
    container.append(el('h1', undefined, 'Workout'))
    container.append(el('p', 'hint', "That exercise plan doesn't exist any more."))
    const back = el('button', 'primary', 'Go to my exercise plans')
    back.addEventListener('click', () => navigate('templates'))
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

  // Carry on with anything typed earlier but not saved, and remember every change
  // from here on, so leaving this page loses nothing.
  const draft = getDraft(profile.id, template.id)
  if (draft) {
    dateInput.value = draft.date
    applyDraft(draft, units, sections)
  }
  form.addEventListener('input', () => {
    setDraft(profile.id, template.id, readDraft(dateInput.value, units, sections))
  })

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

    setDraft(profile.id, template.id, null) // saved: nothing left to remember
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
    const view = el('button', 'primary', 'View progress')
    view.addEventListener('click', () => navigate('progress'))
    row.append(again, view)
    done.append(row)
    form.replaceWith(done)
  }

  if (exercises.length === 0) {
    container.append(el('p', 'hint', 'All the exercises in this exercise plan have been deleted. Edit it on the Exercise Plans page.'))
    return
  }

  if (draft) {
    const fresh = el('button', undefined, 'Start again')
    fresh.type = 'button'
    fresh.addEventListener('click', () => {
      if (!confirm('Clear what you typed and start this workout again?')) return
      setDraft(profile.id, template.id, null)
      renderWorkout(container, profile, template.id)
    })
    form.append(el('p', 'hint', 'Carrying on from where you left off. Not saved yet.'), fresh)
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
