// The Exercise Plans page: a card for each plan to start it (or carry on, if it is
// part filled in), a form to create one, and a button on each to edit or delete it.

import { el } from '../dom.ts'
import { iconButton, renderIcon, renderTypeBadge } from '../icons.ts'
import { navigate } from '../router.ts'
import { deleteTemplate, getDraft, getExercises, getTemplates } from '../storage.ts'
import type { Exercise, Profile, Template } from '../types.ts'
import { renderDeleteCard } from './delete-card.ts'
import { buildTemplateForm, type PlanInput } from './templates.ts'

// The form that is open, if any (id is null for a new plan). Kept here so a redraw
// (e.g. after a sync) doesn't lose what you have chosen.
let openForm: { id: string | null; input: PlanInput } | null = null

// `arrived` is true when you have just opened the page, rather than it being redrawn.
export function renderTemplatesPage(container: HTMLElement, profile: Profile, arrived: boolean): void {
  container.classList.add('plans-page')
  if (arrived) openForm = null
  draw()

  function show(form: typeof openForm): void {
    openForm = form
    container.classList.remove('entering') // don't play the entrance again
    draw()
    window.scrollTo(0, 0)
  }

  function draw(): void {
    container.replaceChildren()
    const existing = getTemplates(profile.id).find((t) => t.id === openForm?.id) ?? null
    if (openForm && (existing || openForm.id === null)) drawForm(openForm.input, existing)
    else drawList()
  }

  function drawList(): void {
    const templates = getTemplates(profile.id)
    const exercises = getExercises()
    const create = iconButton('primary go', 'plus', 'Create Exercise Plan')
    create.addEventListener('click', () => show({ id: null, input: { name: '', exerciseIds: [] } }))
    container.append(el('h1', undefined, 'Exercise Plans'))

    if (templates.length === 0) {
      const welcome = el('section', 'card flush welcome')
      const icon = el('div', 'welcome-icon')
      icon.append(renderIcon('clipboard', 'icon'))
      welcome.append(
        icon,
        el('h2', undefined, 'Make your first plan'),
        el('p', 'hint', 'Save a favourite set of exercises, like "Push day", then log them all in one go.'),
        create,
      )
      container.append(welcome)
      return
    }

    const list = el('div', 'plan-cards')
    list.append(...templates.map((template) => buildCard(template, exercises)))
    container.append(list, create)
  }

  function buildCard(template: Template, all: Exercise[]): HTMLElement {
    const inProgress = getDraft(profile.id, template.id) !== null
    const exercises = template.exerciseIds
      .map((id) => all.find((e) => e.id === id))
      .filter((e): e is Exercise => e !== undefined)

    const card = el('section', inProgress ? 'card flush plan-card in-use' : 'card flush plan-card')
    const head = el('div', 'plan-head')
    const title = el('div', 'plan-title')
    title.append(
      el('h2', undefined, template.name),
      el('span', 'plan-count', exercises.length === 1 ? '1 exercise' : `${exercises.length} exercises`),
    )
    if (inProgress) title.append(el('span', 'plan-status', 'In progress'))
    const settings = el('button', 'row-settings')
    settings.append(renderIcon('settings', 'icon'))
    settings.setAttribute('aria-label', `Edit or delete ${template.name}`)
    settings.addEventListener('click', () =>
      show({ id: template.id, input: { name: template.name, exerciseIds: exercises.map((e) => e.id) } }),
    )
    head.append(title, settings)

    const list = el('ul', 'plan-exercises')
    for (const exercise of exercises) {
      const item = el('li')
      item.append(renderTypeBadge(exercise.type), el('span', undefined, exercise.name))
      list.append(item)
    }

    const start = iconButton('primary', 'bolt', inProgress ? 'Carry on' : 'Start')
    start.setAttribute('aria-label', `${inProgress ? 'Carry on with' : 'Start'} ${template.name}`)
    start.addEventListener('click', () => navigate('workout', template.id))
    card.append(head, list, start)
    return card
  }

  function drawForm(input: PlanInput, existing: Template | null): void {
    const close = (): void => show(null)
    container.append(
      el('h1', undefined, existing ? 'Edit plan' : 'New plan'),
      buildTemplateForm(profile, existing, input, close, close),
    )
    if (existing) {
      renderDeleteCard(container, {
        title: 'Delete exercise plan',
        hint: 'Workouts you already logged with it are not affected.',
        buttonLabel: 'Delete exercise plan',
        warning: `Are you sure you want to delete "${existing.name}"?`,
        onConfirm: () => {
          deleteTemplate(existing.id)
          close()
        },
      })
    }
  }
}
