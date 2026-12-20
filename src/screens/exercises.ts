// Lists all exercises (grouped Cardio / Weights) and lets you add, rename and
// delete your own custom ones. Built-in starter exercises are read-only.

import { el } from '../dom.ts'
import { addExercise, deleteExercise, getExercises, renameExercise } from '../storage.ts'
import type { Exercise, ExerciseType, Profile } from '../types.ts'
import { renderTemplatesSection } from './templates.ts'

const GROUPS: { type: ExerciseType; title: string }[] = [
  { type: 'cardio', title: 'Cardio' },
  { type: 'weights', title: 'Weights' },
]

// True if an exercise of this type already has this name (ignoring capitals).
function nameTaken(name: string, type: ExerciseType, exceptId?: string): boolean {
  const wanted = name.trim().toLowerCase()
  return getExercises().some(
    (e) => e.type === type && e.id !== exceptId && e.name.toLowerCase() === wanted,
  )
}

export function renderExercises(container: HTMLElement, profile: Profile): void {
  container.replaceChildren()
  const refresh = (): void => renderExercises(container, profile)

  container.append(el('h1', undefined, 'Exercises'))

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
      list.append(renderRow(exercise, refresh))
    }
    section.append(list)
    container.append(section)
  }

  // --- Add-exercise form ---
  const form = el('form', 'card')
  form.append(el('h2', undefined, 'Add your own exercise'))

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

function renderRow(exercise: Exercise, refresh: () => void): HTMLLIElement {
  const row = el('li', 'exercise-item')
  row.append(el('span', 'exercise-name', exercise.name))

  if (!exercise.isCustom) {
    row.append(el('span', 'badge', 'Built-in'))
    return row
  }

  const rename = el('button', undefined, 'Rename')
  rename.setAttribute('aria-label', `Rename ${exercise.name}`)
  rename.addEventListener('click', () => {
    const newName = prompt('New name:', exercise.name)?.trim()
    if (!newName || newName === exercise.name) return
    if (nameTaken(newName, exercise.type, exercise.id)) {
      alert(`You already have a ${exercise.type} exercise called "${newName}".`)
      return
    }
    renameExercise(exercise.id, newName)
    refresh()
  })

  const remove = el('button', 'danger', 'Delete')
  remove.setAttribute('aria-label', `Delete ${exercise.name}`)
  remove.addEventListener('click', () => {
    const ok = confirm(
      `Delete "${exercise.name}" and every workout logged with it (for all profiles)? It is also removed from any templates. This cannot be undone.`,
    )
    if (!ok) return
    deleteExercise(exercise.id)
    refresh()
  })

  row.append(rename, remove)
  return row
}
