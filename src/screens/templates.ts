// Workout templates: a saved, named list of exercises such as "Push day".
//   - renderTemplateItem: one template in a list (Home)
//   - buildTemplateForm: the create / edit form (used by the Templates page)
//   - renderTemplateStarters: quick-start buttons (shown on the Log screen)

import { el } from '../dom.ts'
import { iconButton, iconHeading, renderIcon, renderTypeBadge } from '../icons.ts'
import { navigate } from '../router.ts'
import { addTemplate, getDraft, getExercises, getTemplates, updateTemplate } from '../storage.ts'
import { EXERCISE_TYPES, MAX_TEMPLATE_NAME_LENGTH, type Exercise, type Profile, type Template } from '../types.ts'

// One template in a list: tap it to start it, or carry on if it is part filled in
// (used by Home).
export function renderTemplateItem(profile: Profile, template: Template): HTMLLIElement {
  const exercises = getExercises()
  const nameOf = (id: string): string => exercises.find((e) => e.id === id)?.name ?? 'Unknown exercise'
  const inProgress = getDraft(profile.id, template.id) !== null
  const item = el('li', inProgress ? 'exercise-item in-progress' : 'exercise-item')

  const start = el('button', 'exercise-name')
  start.type = 'button'
  const text = el('span', 'template-text')
  text.append(
    el('span', undefined, template.name),
    el('span', 'template-exercises', template.exerciseIds.map(nameOf).join(', ')),
  )
  if (inProgress) text.append(el('span', 'template-status', 'In progress - tap to carry on'))
  start.append(text)
  start.addEventListener('click', () => navigate('workout', template.id))
  item.append(start)
  return item
}

// Buttons that start each of the profile's templates. Shows nothing if there are none.
export function renderTemplateStarters(container: HTMLElement, profile: Profile): void {
  const templates = getTemplates(profile.id)
  if (templates.length === 0) return

  const card = el('section', 'card spaced')
  card.append(el('h2', undefined, 'Start an exercise plan'))
  const row = el('div', 'starters')
  for (const template of templates) {
    const start = el('button', undefined, template.name)
    start.type = 'button'
    start.addEventListener('click', () => navigate('workout', template.id))
    row.append(start)
  }
  card.append(row)
  container.append(card)
}

// What is typed and ticked in the create / edit form so far.
export interface PlanInput {
  name: string
  exerciseIds: string[] // in workout order
}

// The create / edit form. `existing` is the template being edited, or null for a
// new one. `input` is kept up to date as you go, so the form can be redrawn.
export function buildTemplateForm(
  profile: Profile,
  existing: Template | null,
  input: PlanInput,
  onSaved: () => void,
  onCancel: () => void,
): HTMLFormElement {
  const exercises = getExercises()
  const templates = getTemplates(profile.id)
  const form = el('form', 'plan-form')
  form.noValidate = true

  // --- Name ---
  const nameCard = el('section', 'card flush')
  const nameInput = el('input')
  nameInput.type = 'text'
  nameInput.placeholder = 'e.g. Push day'
  nameInput.maxLength = MAX_TEMPLATE_NAME_LENGTH
  nameInput.value = input.name
  nameInput.setAttribute('aria-label', 'Exercise plan name')
  nameInput.addEventListener('input', () => {
    input.name = nameInput.value
    message.textContent = ''
  })
  nameCard.append(iconHeading('clipboard', 'Plan name'), nameInput)

  // --- The chosen exercises, in workout order ---
  const selected = input.exerciseIds
  const orderCard = el('section', 'card flush')
  const orderHint = el('p', 'hint')
  const orderList = el('ol', 'plan-order')
  orderCard.append(iconHeading('dumbbell', 'Your workout'), orderHint, orderList)

  function move(id: string, by: -1 | 1): void {
    const from = selected.indexOf(id)
    selected.splice(from, 1)
    selected.splice(from + by, 0, id)
    update()
    // Keep the keyboard on the exercise that moved.
    const buttons = [...orderList.children[from + by].querySelectorAll('button')]
    const same = buttons[by === -1 ? 0 : 1]
    ;(same.disabled ? buttons.find((b) => !b.disabled) : same)?.focus({ preventScroll: true })
  }

  function moveButton(exercise: Exercise, by: -1 | 1, disabled: boolean): HTMLButtonElement {
    const button = el('button', 'move')
    button.type = 'button'
    button.disabled = disabled
    button.append(renderIcon(by === -1 ? 'up' : 'down', 'icon'))
    button.setAttribute('aria-label', `Move ${exercise.name} ${by === -1 ? 'up' : 'down'}`)
    button.addEventListener('click', () => move(exercise.id, by))
    return button
  }

  // --- Every exercise, to tap on or off ---
  const badges = new Map<string, HTMLElement>()
  const pickCard = el('section', 'card flush')
  pickCard.append(iconHeading('plus', 'Choose exercises'))
  for (const { type, title } of EXERCISE_TYPES) {
    const inGroup = exercises.filter((e) => e.type === type).sort((a, b) => a.name.localeCompare(b.name))
    if (inGroup.length === 0) continue
    const group = el('div', 'checklist')
    group.append(el('h3', 'checklist-title', title))
    for (const exercise of inGroup) {
      const row = el('label', `check-row ${type}`)
      const box = el('input')
      box.type = 'checkbox'
      box.checked = selected.includes(exercise.id)
      box.addEventListener('change', () => {
        if (box.checked) selected.push(exercise.id)
        else selected.splice(selected.indexOf(exercise.id), 1)
        message.textContent = ''
        update()
      })
      const badge = el('span', 'check-order')
      badge.setAttribute('aria-hidden', 'true')
      badges.set(exercise.id, badge)
      row.append(box, renderTypeBadge(type), el('span', 'check-name', exercise.name), badge)
      group.append(row)
    }
    pickCard.append(group)
  }

  // Shows the current choice: the ordered list, and the number beside each exercise.
  function update(): void {
    for (const [id, badge] of badges) {
      const position = selected.indexOf(id)
      badge.classList.toggle('chosen', position >= 0)
      badge.replaceChildren(position >= 0 ? String(position + 1) : renderIcon('plus', 'icon'))
    }
    orderHint.textContent =
      selected.length === 0
        ? 'Nothing chosen yet. Tap exercises below to add them.'
        : selected.length === 1
          ? '1 exercise'
          : `${selected.length} exercises. Use the arrows to change the order.`
    orderList.replaceChildren(
      ...selected.map((id, i) => {
        const exercise = exercises.find((e) => e.id === id)!
        const item = el('li', 'plan-order-item')
        item.append(el('span', 'check-order chosen', String(i + 1)), el('span', 'check-name', exercise.name))
        if (selected.length > 1) item.append(moveButton(exercise, -1, i === 0), moveButton(exercise, 1, i === selected.length - 1))
        return item
      }),
    )
  }

  const message = el('p', 'error')
  message.setAttribute('role', 'alert')
  update()

  const save = iconButton('primary go', 'check', existing ? 'Save changes' : 'Create plan')
  save.type = 'submit'
  const cancel = el('button', 'cancel', 'Cancel')
  cancel.type = 'button'
  cancel.addEventListener('click', onCancel)

  form.addEventListener('submit', (event) => {
    event.preventDefault()
    const name = nameInput.value.trim()
    if (!name) {
      message.textContent = 'Give the exercise plan a name.'
      return
    }
    if (templates.some((t) => t.id !== existing?.id && t.name.toLowerCase() === name.toLowerCase())) {
      message.textContent = `You already have an exercise plan called "${name}".`
      return
    }
    if (selected.length === 0) {
      message.textContent = 'Choose at least one exercise.'
      return
    }
    if (existing) updateTemplate(existing.id, name, selected)
    else addTemplate(profile.id, name, selected)
    onSaved()
  })

  form.append(nameCard, orderCard, pickCard, message, save, cancel)
  return form
}
