// Workout templates: a saved, named list of exercises such as "Push day".
//   - renderTemplatesSection: create, edit, delete and start templates
//     (shown on the Exercises tab)
//   - buildTemplateForm: the create / edit form (also used by the Templates page)
//   - renderTemplateStarters: quick-start buttons (shown on the Log screen)

import { el } from '../dom.ts'
import { navigate } from '../router.ts'
import { addTemplate, deleteTemplate, getDraft, getExercises, getTemplates, updateTemplate } from '../storage.ts'
import { EXERCISE_TYPES, MAX_TEMPLATE_NAME_LENGTH, type Profile, type Template } from '../types.ts'

// One template in a list: tap it to start it, or carry on if it is part filled in
// (used by the Templates page and Home).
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

// `onChange` runs after something is saved or deleted, so the whole screen can redraw.
export function renderTemplatesSection(
  container: HTMLElement,
  profile: Profile,
  onChange: () => void,
): void {
  const section = el('section', 'templates')
  container.append(section)
  draw(null)

  function draw(editingId: string | null): void {
    section.replaceChildren()
    section.append(el('h2', 'section-title', 'Exercise Plans'))

    const exercises = getExercises()
    const nameOf = (id: string): string => exercises.find((e) => e.id === id)?.name ?? 'Unknown exercise'
    const templates = getTemplates(profile.id)

    if (templates.length === 0) {
      section.append(
        el('p', 'hint', 'Save a favourite set of exercises, like "Push day". Then start it from here and log them all in one go.'),
      )
    }

    const list = el('ul', 'exercise-list')
    for (const template of templates) {
      const item = el('li', 'template-item')

      const text = el('div', 'template-text')
      text.append(
        el('div', 'exercise-name', template.name),
        el('div', 'history-date', template.exerciseIds.map(nameOf).join(', ')),
      )

      const start = el('button', 'primary', 'Start')
      start.setAttribute('aria-label', `Start ${template.name}`)
      start.addEventListener('click', () => navigate('workout', template.id))

      const edit = el('button', undefined, 'Edit')
      edit.setAttribute('aria-label', `Edit ${template.name}`)
      edit.addEventListener('click', () => draw(template.id))

      const remove = el('button', 'danger', 'Delete')
      remove.setAttribute('aria-label', `Delete ${template.name}`)
      remove.addEventListener('click', () => {
        if (!confirm(`Delete the exercise plan "${template.name}"? Workouts you already logged are not affected.`)) return
        deleteTemplate(template.id)
        onChange()
      })

      const actions = el('div', 'entry-actions')
      actions.append(start, edit, remove)
      item.append(text, actions)
      list.append(item)
    }
    section.append(list)

    const editing = editingId ? templates.find((t) => t.id === editingId) ?? null : null
    const form = buildTemplateForm(profile, editing, onChange, editing ? () => draw(null) : undefined)
    section.append(form)
    if (editing) form.scrollIntoView({ block: 'nearest' })
  }
}

// The create / edit form. `existing` is the template being edited, or null for a
// new one. Leave out `onCancel` for no Cancel button.
export function buildTemplateForm(
  profile: Profile,
  existing: Template | null,
  onSaved: () => void,
  onCancel?: () => void,
): HTMLFormElement {
  const exercises = getExercises()
  const templates = getTemplates(profile.id)
  const form = el('form', 'card')
  form.noValidate = true
  form.append(el('h2', undefined, existing ? `Edit "${existing.name}"` : 'Create an exercise plan'))

  const nameInput = el('input')
  nameInput.type = 'text'
  nameInput.placeholder = 'Plan name, e.g. Push day'
  nameInput.maxLength = MAX_TEMPLATE_NAME_LENGTH
  nameInput.value = existing?.name ?? ''
  nameInput.setAttribute('aria-label', 'Exercise plan name')

  // The exercises you tick, in the order you tick them (that's the workout order).
  const selected: string[] = existing ? existing.exerciseIds.filter((id) => exercises.some((e) => e.id === id)) : []
  const badges = new Map<string, HTMLElement>()
  function updateBadges(): void {
    for (const [id, badge] of badges) {
      const position = selected.indexOf(id)
      badge.textContent = position >= 0 ? `#${position + 1}` : ''
    }
  }

  const checklist = el('div', 'checklist')
  for (const { type, title } of EXERCISE_TYPES) {
    checklist.append(el('div', 'checklist-title', title))
    for (const exercise of exercises.filter((e) => e.type === type).sort((a, b) => a.name.localeCompare(b.name))) {
      const row = el('label', 'check-row')
      const box = el('input')
      box.type = 'checkbox'
      box.checked = selected.includes(exercise.id)
      box.addEventListener('change', () => {
        if (box.checked) selected.push(exercise.id)
        else selected.splice(selected.indexOf(exercise.id), 1)
        updateBadges()
      })
      const badge = el('span', 'check-order')
      badges.set(exercise.id, badge)
      row.append(box, el('span', 'check-name', exercise.name), badge)
      checklist.append(row)
    }
  }
  updateBadges()

  const message = el('p', 'error')
  message.setAttribute('role', 'alert')

  const save = el('button', 'primary', existing ? 'Save changes' : 'Create exercise plan')
  save.type = 'submit'
  const actions = el('div', 'button-row')
  if (onCancel) {
    const cancel = el('button', undefined, 'Cancel')
    cancel.type = 'button'
    cancel.addEventListener('click', onCancel)
    actions.append(cancel)
  }
  actions.append(save)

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
      message.textContent = 'Tick at least one exercise.'
      return
    }
    if (existing) updateTemplate(existing.id, name, selected)
    else addTemplate(profile.id, name, selected)
    onSaved()
  })

  form.append(
    nameInput,
    el('p', 'hint', 'Tick the exercises in the order you do them.'),
    checklist,
    message,
    actions,
  )
  return form
}
