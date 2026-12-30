// Doing a workout from a template: every exercise on one screen, pre-filled
// from your last session. Change what was different, skip what you didn't do,
// and save them all at once.

import { confetti, countUp, reducedMotion } from '../animate.ts'
import { todayLocal } from '../dates.ts'
import { el } from '../dom.ts'
import { describeEntry, formatDate } from '../format.ts'
import { iconButton, renderIcon, renderTypeBadge } from '../icons.ts'
import { navigate } from '../router.ts'
import { newBests, onlyWeights, round2, volumeByDay } from '../stats.ts'
import { addEntry, getDraft, getEntries, getExercises, getTemplates, setDraft, type WorkoutDraft } from '../storage.ts'
import { MAX_NOTES_LENGTH, type Entry, type Exercise, type Profile } from '../types.ts'
import { kgToUnit, kmToUnit, unitsOf, unitToKg, unitToKm, type Units } from '../units.ts'
import { buildEntryFields, type EntryFields } from './entry-fields.ts'
import { renderNewBests } from './new-bests.ts'
import { renderRestTimer } from './rest-timer.ts'

interface Section {
  exercise: Exercise
  element: HTMLElement
  skip: HTMLInputElement
  fields: EntryFields
  notes: HTMLTextAreaElement
  isDone: () => boolean
  // Ticks the exercise off (folding it away to its result) or opens it again.
  // Nothing happens if its numbers aren't right yet; the card then says why.
  setDone: (done: boolean) => void
}

// One exercise's block: its name, a Skip box, last time's result, the inputs, and
// a Done button. `onDone` runs when that button (or Change) is pressed.
function buildSection(exercise: Exercise, last: Entry | undefined, units: Units, onDone: (section: Section) => void): Section {
  const element = el('section', 'card flush workout-item')

  const head = el('div', 'workout-item-head')
  const skip = el('input')
  skip.type = 'checkbox'
  const skipLabel = el('label', 'skip-toggle')
  skipLabel.append(skip, el('span', undefined, 'Skip'))
  const change = el('button', 'change-done', 'Change')
  change.type = 'button'
  change.setAttribute('aria-label', `Change ${exercise.name}`)
  const tick = el('span', 'item-tick')
  tick.append(renderIcon('check', 'icon'))
  head.append(renderTypeBadge(exercise.type), tick, el('h2', undefined, exercise.name), skipLabel, change)

  // Filled in from the last time you did this exercise (empty if it's your first).
  const fields = buildEntryFields(exercise.type, units, last)

  const notes = el('textarea')
  notes.maxLength = MAX_NOTES_LENGTH
  notes.rows = 1
  notes.placeholder = 'Notes (optional)'
  notes.setAttribute('aria-label', `Notes for ${exercise.name}`)

  // A disabled fieldset switches off everything inside it, which is how Skip works.
  const body = el('fieldset', 'workout-item-body')
  const problem = el('p', 'error')
  problem.setAttribute('role', 'alert')
  const doneButton = iconButton('done-button', 'check', 'Done')
  doneButton.type = 'button'
  doneButton.setAttribute('aria-label', `Done with ${exercise.name}`)
  body.append(...fields.elements, notes, problem, doneButton)
  body.addEventListener('input', () => (problem.textContent = ''))

  skip.addEventListener('change', () => {
    body.disabled = skip.checked
    element.classList.toggle('skipped', skip.checked)
  })

  const hint = el('p', 'hint', last ? `Last time (${formatDate(last.date)}): ${describeEntry(last, units)}` : 'First time - nothing to fill in yet.')
  const result = el('p', 'done-result')
  element.append(head, hint, result, body)

  let isDone = false
  function setDone(done: boolean): void {
    const values = done ? fields.read() : ''
    problem.textContent = done && typeof values === 'string' ? values : ''
    isDone = typeof values !== 'string'
    result.textContent =
      typeof values === 'string' ? '' : describeEntry({ ...values, id: '', profileId: '', exerciseId: exercise.id, date: '' }, units)
    element.classList.toggle('done', isDone)
  }

  const section: Section = { exercise, element, skip, fields, notes, isDone: () => isDone, setDone }
  doneButton.addEventListener('click', () => {
    setDone(true)
    if (!isDone) return
    change.focus({ preventScroll: true }) // the button just pressed has folded away
    onDone(section)
  })
  change.addEventListener('click', () => {
    setDone(false)
    doneButton.focus({ preventScroll: true })
    onDone(section)
  })
  return section
}

function readDraft(date: string, units: Units, sections: Section[]): WorkoutDraft {
  const exercises: WorkoutDraft['exercises'] = {}
  for (const s of sections) {
    exercises[s.exercise.id] = {
      values: s.fields.getTexts(),
      notes: s.notes.value,
      skipped: s.skip.checked,
      ...(s.isDone() ? { done: true } : {}),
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
    } else if (saved.done) {
      s.setDone(true)
    }
  }
}

export function renderWorkout(container: HTMLElement, profile: Profile, templateId: string | null): void {
  container.replaceChildren()
  container.classList.add('workout-page')

  const template = getTemplates(profile.id).find((t) => t.id === templateId)
  if (!template) {
    container.append(el('h1', undefined, 'Workout'))
    container.append(el('p', 'hint', "That exercise plan doesn't exist any more."))
    const back = el('button', 'primary', 'Go to my exercise plans')
    back.addEventListener('click', () => navigate('templates'))
    container.append(back)
    return
  }

  const title = el('h1', undefined, template.name)
  container.append(title)
  renderRestTimer(container)

  const all = getExercises()
  const exercises = template.exerciseIds
    .map((id) => all.find((e) => e.id === id))
    .filter((e): e is Exercise => e !== undefined)
  const units = unitsOf(profile)
  const history = getEntries(profile.id) // newest first

  const form = el('form', 'workout-form')
  form.noValidate = true

  const dateInput = el('input')
  dateInput.type = 'date'
  dateInput.value = todayLocal()
  dateInput.max = todayLocal()
  dateInput.required = true
  const dateField = el('label', 'field')
  dateField.append(el('span', undefined, 'Date'), dateInput)

  const sections = exercises.map((exercise) =>
    buildSection(exercise, history.find((e) => e.exerciseId === exercise.id), units, moveOn),
  )

  // Carry on with anything typed earlier but not saved, and remember every change
  // from here on, so leaving this page loses nothing.
  const draft = getDraft(profile.id, template.id)
  if (draft) {
    dateInput.value = draft.date
    applyDraft(draft, units, sections)
  }
  const remember = (): void => setDraft(profile.id, template.id, readDraft(dateInput.value, units, sections))
  form.addEventListener('input', remember)

  // How far through the workout you are. Stays at the top while you scroll.
  const progress = el('div', 'workout-progress')
  progress.setAttribute('role', 'status')
  const progressText = el('span')
  const progressBar = el('div', 'progress-track')
  const progressFill = el('div', 'progress-fill')
  progressBar.append(progressFill)
  progress.append(progressText, progressBar)
  function updateProgress(): void {
    const total = sections.filter((s) => !s.skip.checked).length
    const done = sections.filter((s) => s.isDone()).length
    const complete = total > 0 && done === total
    progressText.textContent =
      total === 0 ? 'Everything is skipped' : complete ? 'All done - now save your workout!' : `${done} of ${total} done`
    progressFill.style.width = `${total === 0 ? 0 : (done / total) * 100}%`
    progress.classList.toggle('complete', complete)
  }
  form.addEventListener('change', updateProgress) // Skip was ticked or unticked
  updateProgress()

  // After ticking an exercise off, go to the next one still to do, or to Save.
  function moveOn(from: Section): void {
    remember()
    updateProgress()
    if (!from.isDone()) return
    const left = (s: Section): boolean => !s.isDone() && !s.skip.checked
    const next = sections.slice(sections.indexOf(from) + 1).find(left) ?? sections.find(left)
    const behavior = reducedMotion() ? 'auto' : 'smooth'
    if (next) next.element.scrollIntoView({ block: 'start', behavior })
    else save.scrollIntoView({ block: 'center', behavior })
  }

  const message = el('p', 'error')
  message.setAttribute('role', 'alert')
  const save = iconButton('primary go', 'check', 'Save workout')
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
    // Someone who ticks exercises off may have stopped early: the rest still hold
    // last time's numbers, so check before saving those.
    const unticked = chosen.filter((s) => !s.isDone())
    if (unticked.length > 0 && unticked.length < chosen.length) {
      const names = unticked.map((s) => s.exercise.name).join(', ')
      if (!confirm(`Not ticked as done: ${names}.\n\nSave with the numbers shown anyway? To leave an exercise out, press Cancel and tick Skip on it.`)) return
    }

    const saved: Entry[] = []
    for (const { section, values, notes } of ready) {
      saved.push(addEntry({
        ...values,
        profileId: profile.id,
        exerciseId: section.exercise.id,
        date: dateInput.value,
        ...(notes ? { notes } : {}),
      }))
    }

    setDraft(profile.id, template.id, null) // saved: nothing left to remember
    showDone(saved)
  })

  // After saving, replace the form with a summary (so it can't be saved twice by accident).
  function showDone(saved: Entry[]): void {
    const done = el('section', 'card spaced workout-done')
    const tick = el('span', 'done-tick')
    tick.append(renderIcon('check', 'icon'))
    const text = el('div')
    text.setAttribute('role', 'status')
    text.append(el('h2', undefined, 'Workout saved!'), el('p', 'hint', formatDate(saved[0].date)))

    const sets = saved.reduce((sum, e) => sum + (e.type === 'cardio' ? 0 : e.sets), 0)
    const liftedKg = volumeByDay(onlyWeights(saved))[0]?.value ?? 0
    const numbers = el('div', 'done-numbers')
    const number = (value: number, label: string): void => {
      const item = el('div')
      item.append(el('div', 'stat-value count-up', value.toLocaleString()), el('div', 'stat-label', label))
      numbers.append(item)
    }
    number(saved.length, saved.length === 1 ? 'exercise' : 'exercises')
    if (sets > 0) number(sets, sets === 1 ? 'set' : 'sets')
    if (liftedKg > 0) number(Math.round(kgToUnit(liftedKg, units.weight)), `${units.weight} lifted`)
    done.append(tick, text, numbers)

    const bests = newBests(history, saved)
    if (bests.length > 0) {
      done.append(renderNewBests(bests, (id) => exercises.find((e) => e.id === id)?.name ?? 'Unknown exercise', units))
    }

    const row = el('div', 'button-row')
    const again = el('button', undefined, 'Do it again')
    again.addEventListener('click', () => renderWorkout(container, profile, template!.id))
    const view = el('button', 'primary', 'View progress')
    view.addEventListener('click', () => navigate('progress'))
    row.append(again, view)
    done.append(row)
    form.remove()
    title.after(done) // above the rest timer, so it is the first thing you see
    window.scrollTo(0, 0)
    countUp(done)
    if (bests.length > 0) confetti()
  }

  if (exercises.length === 0) {
    container.append(el('p', 'hint', 'All the exercises in this exercise plan have been deleted. Edit it on the Exercise Plans page.'))
    return
  }

  const start = el('section', 'card flush')
  if (draft) {
    const fresh = el('button', undefined, 'Start again')
    fresh.type = 'button'
    fresh.addEventListener('click', () => {
      if (!confirm('Clear what you typed and start this workout again?')) return
      setDraft(profile.id, template.id, null)
      renderWorkout(container, profile, template.id)
    })
    start.append(el('p', 'hint', 'Carrying on from where you left off. Not saved yet.'), fresh)
  }

  start.append(
    dateField,
    el('p', 'hint', 'Numbers are filled in from your last session. Change anything that was different, then press Done. Tick Skip for exercises you did not do.'),
  )
  form.append(
    start,
    progress,
    ...sections.map((s) => s.element),
    message,
    save,
  )
  container.append(form)
}
