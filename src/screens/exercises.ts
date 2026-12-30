// Lists all exercises (grouped Cardio / Weights / Body Weight), with a search box
// and filters to find one quickly. Tap one to log it, or use the button beside it
// to rename or delete it. New exercises are added here too.

import { todayLocal } from '../dates.ts'
import { el } from '../dom.ts'
import { describeDaysAgo, describeEntry } from '../format.ts'
import { iconButton, iconHeading, renderIcon, renderTypeBadge } from '../icons.ts'
import { navigate } from '../router.ts'
import { addExercise, getEntries, getExercises } from '../storage.ts'
import { EXERCISE_TYPES, type Entry, type Exercise, type ExerciseType, type Profile } from '../types.ts'
import { unitsOf, type Units } from '../units.ts'

const GROUPS = EXERCISE_TYPES

// What is being looked for. Kept here so a redraw (e.g. after a sync) doesn't lose it.
let search = ''
let filter: ExerciseType | 'all' = 'all'

// True if an exercise of this type already has this name (ignoring capitals).
export function nameTaken(name: string, type: ExerciseType, exceptId?: string): boolean {
  const wanted = name.trim().toLowerCase()
  return getExercises().some(
    (e) => e.type === type && e.id !== exceptId && e.name.toLowerCase() === wanted,
  )
}

// `arrived` is true when you have just opened the page, rather than it being redrawn.
export function renderExercises(container: HTMLElement, profile: Profile, arrived: boolean): void {
  if (arrived) {
    search = ''
    filter = 'all'
  }
  draw(container, profile)
}

function draw(container: HTMLElement, profile: Profile, addedId?: string): void {
  container.replaceChildren()
  container.classList.add('exercises-page')

  const exercises = getExercises()
  const units = unitsOf(profile)
  const last = new Map<string, Entry>() // the latest entry of each exercise
  for (const entry of getEntries(profile.id)) {
    if (!last.has(entry.exerciseId)) last.set(entry.exerciseId, entry) // newest first
  }

  // --- Heading, with a shortcut to the form further down ---
  const { form, nameInput, setType } = buildAddForm((added) => {
    search = ''
    filter = 'all'
    container.classList.remove('entering') // don't play the entrance again
    draw(container, profile, added.id)
  })
  function openForm(name: string): void {
    nameInput.value = name
    if (filter !== 'all') setType(filter)
    nameInput.focus({ preventScroll: true })
    form.scrollIntoView({ block: 'center' })
  }

  const head = el('div', 'page-head')
  const add = iconButton('', 'plus', 'New')
  add.setAttribute('aria-label', 'Add a new exercise')
  add.addEventListener('click', () => openForm(''))
  head.append(el('h1', undefined, 'Exercises'), add)

  // --- Search box and type filters ---
  const tools = el('div', 'find-tools')
  const searchBox = el('label', 'search-box')
  const searchInput = el('input')
  searchInput.type = 'search'
  searchInput.placeholder = 'Find an exercise'
  searchInput.value = search
  searchInput.setAttribute('aria-label', 'Find an exercise')
  searchInput.addEventListener('input', () => {
    search = searchInput.value
    drawList()
  })
  searchBox.append(renderIcon('search', 'icon'), searchInput)

  const chips = el('div', 'chips')
  for (const { type, title } of [{ type: 'all' as const, title: 'All' }, ...GROUPS]) {
    const chip = el('button', `chip ${type}`, title)
    chip.type = 'button'
    chip.setAttribute('aria-pressed', String(filter === type))
    chip.addEventListener('click', () => {
      filter = type
      for (const other of chips.children) other.setAttribute('aria-pressed', String(other === chip))
      drawList()
    })
    chips.append(chip)
  }
  tools.append(searchBox, chips)

  // --- One card per type, showing what matches ---
  const lists = el('div', 'exercise-groups')
  function drawList(): void {
    if (lists.hasChildNodes()) container.classList.remove('entering')
    lists.replaceChildren()
    const wanted = search.trim().toLowerCase()

    for (const group of GROUPS) {
      if (filter !== 'all' && filter !== group.type) continue
      const found = exercises
        .filter((e) => e.type === group.type && e.name.toLowerCase().includes(wanted))
        .sort((a, b) => a.name.localeCompare(b.name))
      if (found.length === 0) continue

      const section = el('section', 'card flush exercise-group')
      const heading = el('h2', undefined, group.title)
      heading.append(el('span', 'group-count', String(found.length)))
      const list = el('ul', 'exercise-rows')
      for (const exercise of found) list.append(renderRow(exercise, last.get(exercise.id), units, exercise.id === addedId))
      section.append(heading, list)
      lists.append(section)
    }

    if (!lists.hasChildNodes()) {
      const typed = search.trim()
      const empty = el('section', 'card flush nothing-found')
      empty.append(el('p', 'hint', typed ? `No exercises match "${typed}".` : 'No exercises here yet.'))
      const create = iconButton('primary', 'plus', typed ? `Add "${typed}"` : 'Add an exercise')
      create.addEventListener('click', () => openForm(typed))
      empty.append(create)
      lists.append(empty)
    }
  }
  drawList()

  const plans = iconButton('primary go create-plan', 'clipboard', 'Create Exercise Plan')
  plans.addEventListener('click', () => navigate('templates'))

  container.append(head, el('p', 'hint page-hint', 'Tap an exercise to log it.'), tools, lists, form, plans)

  if (addedId) container.querySelector('.just-added')?.scrollIntoView({ block: 'center' })
}

// The "Add your own exercise" form.
function buildAddForm(onAdded: (exercise: Exercise) => void): {
  form: HTMLFormElement
  nameInput: HTMLInputElement
  setType: (type: ExerciseType) => void
} {
  const form = el('form', 'card add-exercise')
  form.append(
    iconHeading('plus', 'Add your own exercise'),
    el('p', 'hint', "Can't see your exercise? Add it once and you can track it from then on."),
  )

  const nameInput = el('input')
  nameInput.type = 'text'
  nameInput.placeholder = 'Exercise name'
  nameInput.maxLength = 40
  nameInput.required = true
  nameInput.setAttribute('aria-label', 'Exercise name')

  // Pick the type by tapping its picture.
  const types = el('div', 'type-choices')
  types.setAttribute('role', 'radiogroup')
  types.setAttribute('aria-label', 'Exercise type')
  const radios = GROUPS.map((group, i) => {
    const radio = el('input')
    radio.type = 'radio'
    radio.name = 'exercise-type'
    radio.value = group.type
    radio.checked = i === 0
    const choice = el('label', 'type-choice')
    choice.append(radio, renderTypeBadge(group.type), el('span', undefined, group.title))
    types.append(choice)
    return radio
  })
  const setType = (type: ExerciseType): void => radios.forEach((radio) => (radio.checked = radio.value === type))

  const message = el('p', 'error')
  message.setAttribute('role', 'alert')
  form.addEventListener('input', () => (message.textContent = ''))

  const submit = el('button', 'primary', 'Add exercise')
  submit.type = 'submit'

  form.addEventListener('submit', (event) => {
    event.preventDefault()
    const name = nameInput.value.trim()
    const type = radios.find((radio) => radio.checked)!.value as ExerciseType
    if (!name) return
    if (nameTaken(name, type)) {
      message.textContent = `You already have a ${type} exercise called "${name}".`
      return
    }
    onAdded(addExercise(name, type))
  })

  form.append(nameInput, types, message, submit)
  return { form, nameInput, setType }
}

function renderRow(exercise: Exercise, last: Entry | undefined, units: Units, added: boolean): HTMLLIElement {
  const row = el('li', added ? 'exercise-row just-added' : 'exercise-row')

  // Tapping the exercise opens the Log screen with it already chosen.
  const pick = el('button', 'exercise-pick')
  pick.type = 'button'
  const text = el('span', 'exercise-text')
  text.append(
    el('span', 'exercise-title', exercise.name),
    el('span', 'exercise-last', last ? `${describeDaysAgo(last.date, todayLocal())}: ${describeEntry(last, units)}` : 'Not logged yet'),
  )
  pick.append(renderTypeBadge(exercise.type), text)
  pick.addEventListener('click', () => navigate('log', exercise.id))

  // Opens this exercise's settings (rename / delete).
  const settings = el('button', 'row-settings')
  settings.type = 'button'
  settings.append(renderIcon('settings', 'icon'))
  settings.setAttribute('aria-label', `Settings for ${exercise.name}`)
  settings.addEventListener('click', () => navigate('exercise-settings', exercise.id))

  row.append(pick, settings)
  return row
}
