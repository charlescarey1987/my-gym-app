// Settings for one exercise (reached from the cog on the Exercises
// screen): rename it, or delete it.

import { el } from '../dom.ts'
import { iconHeading, renderTypeBadge } from '../icons.ts'
import { navigate } from '../router.ts'
import { deleteExercise, getExercises, renameExercise } from '../storage.ts'
import { renderDeleteCard } from './delete-card.ts'
import { nameTaken } from './exercises.ts'

export function renderExerciseSettings(container: HTMLElement, exerciseId: string | null): void {
  container.classList.add('settings-page')
  const back = el('button', 'back', '← All exercises')
  back.addEventListener('click', () => navigate('exercises'))
  container.append(back)

  const exercise = getExercises().find((e) => e.id === exerciseId)
  // An exercise that no longer exists (e.g. just deleted).
  if (!exercise) {
    container.append(el('h1', undefined, 'Exercise settings'), el('p', 'hint', "That exercise no longer exists."))
    return
  }

  const title = el('div', 'progress-title')
  const heading = el('h1', undefined, exercise.name)
  title.append(renderTypeBadge(exercise.type), heading)
  container.append(title)

  // --- Rename ---
  const form = el('form', 'card')
  form.noValidate = true
  form.append(iconHeading('pencil', 'Exercise name'))

  const input = el('input')
  input.type = 'text'
  input.maxLength = 40
  input.value = exercise.name
  input.setAttribute('aria-label', 'Exercise name')

  const save = el('button', 'primary', 'Save name')
  save.type = 'submit'
  const message = el('p', 'hint')
  message.setAttribute('role', 'status')
  input.addEventListener('input', () => {
    message.textContent = ''
  })

  let currentName = exercise.name
  form.addEventListener('submit', (event) => {
    event.preventDefault()
    const newName = input.value.trim()
    if (!newName) {
      message.textContent = 'Type a name for the exercise.'
      return
    }
    if (newName === currentName) {
      message.textContent = 'Name saved.'
      return
    }
    if (nameTaken(newName, exercise.type, exercise.id)) {
      message.textContent = `You already have a ${exercise.type} exercise called "${newName}".`
      return
    }
    try {
      renameExercise(exercise.id, newName)
      currentName = newName
      input.value = newName
      heading.textContent = newName
      message.textContent = 'Name saved.'
    } catch {
      message.textContent = "Couldn't save the name (the browser may be out of space)."
    }
  })

  form.append(input, save, message)
  container.append(form)

  // --- Delete (two steps) ---
  renderDeleteCard(container, {
    title: 'Delete exercise',
    hint: 'Removes this exercise from the app and from any exercise plans.',
    buttonLabel: 'Delete exercise',
    warning: 'Are you sure you want to delete this? Deleting will remove all user data related to the exercise',
    onConfirm: () => {
      navigate('exercises') // so we don't land on a screen for a deleted exercise
      deleteExercise(exercise.id)
    },
  })
}
