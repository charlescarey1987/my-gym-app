// Log one exercise (reached by tapping it on the Exercises page): how you did last
// time and your best, then the boxes for its type.
//   Cardio      -> distance, time, difficulty
//   Weights     -> weight and reps of each set
//   Body weight -> reps of each set

import { todayLocal } from '../dates.ts'
import { el } from '../dom.ts'
import { describeDaysAgo, describeEntry, formatDate } from '../format.ts'
import { iconButton, renderIcon, renderTypeBadge, type IconName } from '../icons.ts'
import { navigate } from '../router.ts'
import { newBests, onlyWeights, personalBests, totalReps, volumeByDay, type PersonalBest } from '../stats.ts'
import { addEntry, getEntries, getExercises } from '../storage.ts'
import { MAX_NOTES_LENGTH, type Entry, type Exercise, type Profile } from '../types.ts'
import { formatDistance, formatPaceWithUnit, formatWeight, kgToUnit, unitsOf, type Units } from '../units.ts'
import { buildEntryFields } from './entry-fields.ts'
import { showSavedCard } from './saved-card.ts'

// What has been typed but not saved. Kept here so a redraw (e.g. after a sync)
// doesn't lose it; leaving the page forgets it. `fromLast` means the boxes were
// filled in from last time.
let typed: { date: string; texts: string[]; notes: string; fromLast: boolean } | null = null

function describeBest(best: PersonalBest, units: Units): string {
  if (best.type === 'weights') return formatWeight(best.heaviestKg, units.weight)
  if (best.type === 'bodyweight') return `${best.mostReps} reps`
  return `Longest ${formatDistance(best.longestKm, units.distance)}, fastest ${formatPaceWithUnit(best.fastestPace, units.distance)}`
}

// An icon with a small label and what it says underneath.
function fact(icon: IconName, label: string, value: string): HTMLElement {
  const row = el('div', 'icon-row')
  const text = el('div', 'icon-row-text')
  text.append(el('div', 'stat-label', label), el('div', 'fact-value', value))
  row.append(renderIcon(icon, `icon ${icon}`), text)
  return row
}

// `arrived` is true when you have just opened the page, rather than it being redrawn.
export function renderLog(container: HTMLElement, profile: Profile, exerciseId: string | null, arrived: boolean): void {
  if (arrived) typed = null
  container.classList.add('log-page')

  const back = el('button', 'back', '← All exercises')
  back.addEventListener('click', () => navigate('exercises'))
  container.replaceChildren(back)

  const exercise = getExercises().find((e) => e.id === exerciseId)
  if (!exercise) {
    container.append(el('h1', undefined, 'Log a workout'), el('p', 'hint', 'Choose an exercise from the Exercises page to log it.'))
    return
  }
  if (arrived) window.scrollTo(0, 0) // the list you came from may have been scrolled down

  const title = el('div', 'progress-title')
  title.append(renderTypeBadge(exercise.type), el('h1', undefined, exercise.name))
  container.append(title)
  drawForm(container, title, profile, exercise)
}

function drawForm(container: HTMLElement, title: HTMLElement, profile: Profile, exercise: Exercise): void {
  const units = unitsOf(profile)
  const history = getEntries(profile.id) // newest first
  const own = history.filter((e) => e.exerciseId === exercise.id)
  const last: Entry | undefined = own[0]

  const form = el('form', 'workout-form')
  form.noValidate = true // we show our own friendly error messages instead

  // --- Last time, and your best ---
  const about = el('section', 'card flush')
  if (last) {
    about.append(
      fact('calendar', `Last time (${describeDaysAgo(last.date, todayLocal())})`, describeEntry(last, units)),
      fact('trophy', 'Your best', describeBest(personalBests(own)[0], units)),
    )
    const same = el('button', undefined, "Fill in last time's numbers")
    same.type = 'button'
    same.addEventListener('click', () => {
      useFields(true)
      message.textContent = ''
      remember()
    })
    about.append(same)
  } else {
    about.append(fact('bolt', 'First time', 'Nothing to beat yet - good luck!'))
  }

  // --- What you did ---
  const card = el('section', 'card flush')
  const dateInput = el('input')
  dateInput.type = 'date'
  dateInput.value = typed?.date ?? todayLocal()
  dateInput.max = todayLocal()
  dateInput.required = true
  const dateField = el('label', 'field')
  dateField.append(el('span', undefined, 'Date'), dateInput)

  const fieldsArea = el('div', 'fields')
  let fields = buildEntryFields(exercise.type, units)
  let fromLast = false
  function useFields(lastTime: boolean): void {
    fromLast = lastTime
    fields = buildEntryFields(exercise.type, units, lastTime ? last : undefined)
    fieldsArea.replaceChildren(...fields.elements)
  }
  useFields(typed?.fromLast ?? false)
  if (typed) fields.setTexts(typed.texts)

  const notesInput = el('textarea')
  notesInput.maxLength = MAX_NOTES_LENGTH
  notesInput.rows = 2
  notesInput.placeholder = 'e.g. felt strong, shoulder a bit tight'
  notesInput.value = typed?.notes ?? ''
  const notesField = el('label', 'field')
  notesField.append(el('span', undefined, 'Notes (optional)'), notesInput)
  card.append(dateField, fieldsArea, notesField)

  const message = el('p', 'error')
  message.setAttribute('role', 'alert')
  const save = iconButton('primary go', 'check', 'Save workout')
  save.type = 'submit'

  function remember(): void {
    typed = { date: dateInput.value, texts: fields.getTexts(), notes: notesInput.value, fromLast }
  }
  form.addEventListener('input', () => {
    message.textContent = ''
    remember()
  })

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
      message.textContent = values // a problem to show
      return
    }

    const notes = notesInput.value.trim()
    const saved = addEntry({
      ...values,
      profileId: profile.id,
      exerciseId: exercise.id,
      date: dateInput.value,
      ...(notes ? { notes } : {}), // only store a note if there is one
    })
    typed = null
    form.remove() // so it can't be saved twice by accident
    celebrate(saved)
  })

  function celebrate(saved: Entry): void {
    const numbers: [number, string][] = []
    if (saved.type !== 'cardio') numbers.push([saved.sets, saved.sets === 1 ? 'set' : 'sets'])
    if (saved.type === 'bodyweight') numbers.push([totalReps(saved), 'reps'])
    const liftedKg = volumeByDay(onlyWeights([saved]))[0]?.value ?? 0
    if (liftedKg > 0) numbers.push([Math.round(kgToUnit(liftedKg, units.weight)), `${units.weight} lifted`])

    const again = el('button', undefined, 'Log another')
    again.addEventListener('click', () => {
      container.querySelector('.workout-done')?.remove()
      drawForm(container, title, profile, exercise)
    })
    const progress = el('button', 'primary', 'View progress')
    progress.addEventListener('click', () => navigate('progress', exercise.id))
    showSavedCard(title, {
      title: 'Saved!',
      lines: [describeEntry(saved, units), formatDate(saved.date)],
      numbers,
      bests: newBests(history, [saved]),
      nameOf: () => exercise.name,
      units,
      buttons: [again, progress],
    })
  }

  form.append(about, card, message, save)
  container.append(form)
}
