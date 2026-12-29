// The Templates page: tap a template to start it (or carry on, if it is part
// filled in), create a new one, or use the cog to edit or delete one.

import { el } from '../dom.ts'
import { deleteTemplate, getTemplates } from '../storage.ts'
import type { Profile } from '../types.ts'
import { renderDeleteCard } from './delete-card.ts'
import { buildTemplateForm, renderTemplateItem } from './templates.ts'

export function renderTemplatesPage(container: HTMLElement, profile: Profile): void {
  showList()

  function showList(): void {
    container.replaceChildren(el('h1', undefined, 'Exercise Plans'))
    const templates = getTemplates(profile.id)

    container.append(
      el(
        'p',
        'hint',
        templates.length === 0
          ? 'Save a favourite set of exercises, like "Push day", then log them all in one go.'
          : 'Tap an exercise plan to start it.',
      ),
    )

    const list = el('ul', 'exercise-list')
    for (const template of templates) {
      const item = renderTemplateItem(profile, template)
      const cog = el('button', 'cog', '⚙️')
      cog.setAttribute('aria-label', `Edit or delete ${template.name}`)
      cog.addEventListener('click', () => showForm(template.id))
      item.append(cog)
      list.append(item)
    }

    const create = el('button', 'primary go', 'Create Exercise Plan')
    create.addEventListener('click', () => showForm(null))
    container.append(list, create)
  }

  // Create a template, or edit the one with this id.
  function showForm(templateId: string | null): void {
    const existing = getTemplates(profile.id).find((t) => t.id === templateId) ?? null
    container.replaceChildren(el('h1', undefined, 'Exercise Plans'), buildTemplateForm(profile, existing, showList, showList))
    if (existing) {
      renderDeleteCard(container, {
        title: 'Delete exercise plan',
        hint: 'Workouts you already logged with it are not affected.',
        buttonLabel: 'Delete exercise plan',
        warning: `Are you sure you want to delete "${existing.name}"?`,
        onConfirm: () => {
          deleteTemplate(existing.id)
          showList()
        },
      })
    }
    window.scrollTo(0, 0)
  }
}
