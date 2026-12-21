// Lists all exercises (grouped Cardio / Weights) and lets you add, rename and
// delete your own custom ones. Built-in starter exercises are read-only.

import { el } from '../dom.ts'
import { navigate } from '../router.ts'
import { addExercise, deleteExercise, getExercises, renameExercise } from '../storage.ts'
import { EXERCISE_TYPES, type Exercise, type ExerciseType, type Profile } from '../types.ts'
import { renderTemplatesSection } from './templates.ts'

const GROUPS = EXERCISE_TYPES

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
  // Tapping the name opens the Log screen with this exercise already chosen.
  const pick = el('button', 'exercise-name', exercise.name)
  pick.type = 'button'
  pick.setAttribute('aria-label', `Log ${exercise.name}`)
  pick.addEventListener('click', () => navigate('log', exercise.id))
  row.append(pick)

  if (!exercise.isCustom) {
    row.append(el('span', 'badge', 'Built-in'))
    return row
  }

  const rename = el('button', undefined, 'Rename')
  rename.setAttribute('aria-label', `Rename ${exercise.name}`)

  // Rename turns this row into a small form. Cancel puts the row back as it was.
  rename.addEventListener('click', () => {
    const original = [...row.childNodes]

    const form = el('form', 'rename-form')
    form.noValidate = true

    const input = el('input')
    input.type = 'text'
    input.maxLength = 40
    input.value = exercise.name
    input.setAttribute('aria-label', `New name for ${exercise.name}`)

    const message = el('p', 'error')
    message.setAttribute('role', 'alert')

    const save = el('button', 'primary', 'Save')
    save.type = 'submit'

    const cancel = el('button', undefined, 'Cancel')
    cancel.type = 'button'

    function stopEditing(): void {
      row.replaceChildren(...original)
      rename.focus() // keep the keyboard where it was
    }

    cancel.addEventListener('click', stopEditing)
    input.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') stopEditing()
    })
    input.addEventListener('input', () => {
      message.textContent = '' // clear the error as soon as they start fixing it
    })

    form.addEventListener('submit', (event) => {
      event.preventDefault()
      const newName = input.value.trim()
      if (!newName) {
        message.textContent = 'Type a name for the exercise.'
        return
      }
      if (newName === exercise.name) {
        stopEditing() // nothing changed
        return
      }
      if (nameTaken(newName, exercise.type, exercise.id)) {
        message.textContent = `You already have a ${exercise.type} exercise called "${newName}".`
        return
      }
      renameExercise(exercise.id, newName)
      refresh()
    })

    form.append(input, save, cancel, message)
    row.replaceChildren(form)
    input.focus()
    input.select() // the whole name is highlighted, so typing replaces it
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
