// Lists all exercises (grouped Cardio / Weights) and lets you add, rename and
// delete any of them from the cog on each row.

import { el } from '../dom.ts'
import { navigate } from '../router.ts'
import { addExercise, getExercises } from '../storage.ts'
import { EXERCISE_TYPES, type Exercise, type ExerciseType, type Profile } from '../types.ts'
import { renderTemplatesSection } from './templates.ts'

const GROUPS = EXERCISE_TYPES

// True if an exercise of this type already has this name (ignoring capitals).
export function nameTaken(name: string, type: ExerciseType, exceptId?: string): boolean {
  const wanted = name.trim().toLowerCase()
  return getExercises().some(
    (e) => e.type === type && e.id !== exceptId && e.name.toLowerCase() === wanted,
  )
}

export function renderExercises(container: HTMLElement, profile: Profile): void {
  container.replaceChildren()
  const refresh = (): void => renderExercises(container, profile)

  container.append(el('h1', undefined, 'Exercises'))
  container.append(
    el(
      'p',
      'hint',
      'This is where you can tailor your gym experience. You can add and remove exercises to track your progress. By clicking on an exercise it will prompt you to log your session.',
    ),
  )

  const exercises = getExercises()

  // --- One section per type ---
  for (const group of GROUPS) {
    const section = el('section')
    section.append(el('h2', undefined, group.title))

    const list = el('ul', 'exercise-list')
    const inGroup = exercises
      .filter((e) => e.type === group.type)
      .sort((a, b) => a.name.localeCompare(b.name))

    for (const exercise of inGroup) {
      list.append(renderRow(exercise))
    }
    section.append(list)
    container.append(section)
  }

  // --- Add-exercise form ---
  const form = el('form', 'card')
  form.append(
    el('h2', undefined, 'Add your own exercise'),
    el('p', 'hint', 'Your exercise not listed, create it here so that you can track it going forward. You only need to add a specific exercise once.'),
  )

  const nameInput = el('input')
  nameInput.type = 'text'
  nameInput.placeholder = 'Exercise name'
  nameInput.maxLength = 40
  nameInput.required = true
  nameInput.setAttribute('aria-label', 'Exercise name')

  const typeSelect = el('select')
  typeSelect.setAttribute('aria-label', 'Exercise type')
  for (const group of GROUPS) {
    const option = el('option', undefined, group.title)
    option.value = group.type
    typeSelect.append(option)
  }

  const message = el('p', 'error')
  message.setAttribute('role', 'alert')

  const submit = el('button', 'primary', 'Add exercise')
  submit.type = 'submit'

  form.addEventListener('submit', (event) => {
    event.preventDefault()
    const name = nameInput.value.trim()
    const type = typeSelect.value as ExerciseType
    if (!name) return
    if (nameTaken(name, type)) {
      message.textContent = `You already have a ${type} exercise called "${name}".`
      return
    }
    addExercise(name, type)
    refresh()
  })

  form.append(nameInput, typeSelect, message, submit)
  container.append(form)

  renderTemplatesSection(container, profile, refresh)
}

function renderRow(exercise: Exercise): HTMLLIElement {
  const row = el('li', 'exercise-item')
  // Tapping the name opens the Log screen with this exercise already chosen.
  const pick = el('button', 'exercise-name', exercise.name)
  pick.type = 'button'
  pick.setAttribute('aria-label', `Log ${exercise.name}`)
  pick.addEventListener('click', () => navigate('log', exercise.id))
  row.append(pick)

  // The cog opens this exercise's settings (rename / delete).
  const cog = el('button', 'cog', '⚙️')
  cog.setAttribute('aria-label', `Settings for ${exercise.name}`)
  cog.addEventListener('click', () => navigate('exercise-settings', exercise.id))
  row.append(cog)
  return row
}