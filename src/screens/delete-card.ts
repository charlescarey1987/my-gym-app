// A "Delete" card with two steps: press the button, then confirm in a warning.
// Used for deleting a profile and deleting an exercise.

import { el } from '../dom.ts'
import { iconHeading } from '../icons.ts'

export function renderDeleteCard(
  container: HTMLElement,
  options: {
    title: string // heading, e.g. "Delete profile"
    hint: string // one line under the heading
    buttonLabel: string
    warning: string // the "Are you sure..." text
    onConfirm: () => void // may throw; the card then shows an error
  },
): void {
  const card = el('section', 'card')
  card.append(iconHeading('trash', options.title))

  const button = el('button', 'danger', options.buttonLabel)
  button.type = 'button'

  const warning = el('div', 'delete-warning')
  warning.setAttribute('role', 'alertdialog')
  warning.setAttribute('aria-label', options.title)
  warning.hidden = true

  const confirm = el('button', 'danger', 'Yes, delete')
  confirm.type = 'button'
  const cancel = el('button', undefined, 'Cancel')
  cancel.type = 'button'
  const error = el('p', 'error')
  error.setAttribute('role', 'alert')
  const buttons = el('div', 'photo-buttons')
  buttons.append(confirm, cancel)
  warning.append(el('p', undefined, options.warning), buttons, error)

  button.addEventListener('click', () => {
    warning.hidden = false
    button.hidden = true
    cancel.focus()
  })
  cancel.addEventListener('click', () => {
    warning.hidden = true
    button.hidden = false
    error.textContent = ''
    button.focus()
  })
  confirm.addEventListener('click', () => {
    try {
      options.onConfirm()
    } catch {
      error.textContent = "Couldn't delete it. Please try again."
    }
  })

  card.append(el('p', 'hint', options.hint), button, warning)
  container.append(card)
}
