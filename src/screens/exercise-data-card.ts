// The "Exercise data" card on Settings: deletes everything this profile has
// logged, and their challenge results, after asking in a pop-up. The profile itself, the list of exercises and
// the exercise plans stay.

import { el } from '../dom.ts'
import { iconButton, iconHeading, renderIcon } from '../icons.ts'
import { deleteAllExerciseData, getEntries, getTestResults } from '../storage.ts'
import type { Profile } from '../types.ts'

export function renderExerciseDataCard(container: HTMLElement, profile: Profile): void {
  const card = el('section', 'card')
  const hint = el('p', 'hint')
  const open = el('button', 'danger', 'Delete All Exercise Data')
  open.type = 'button'
  const status = el('p', 'success')
  status.setAttribute('role', 'status')

  function update(): void {
    const count = getEntries(profile.id).length
    const tests = getTestResults(profile.id).length
    open.disabled = count === 0 && tests === 0
    const what = [
      ...(count > 0 ? [count === 1 ? '1 exercise' : `${count} exercises`] : []),
      ...(tests > 0 ? [tests === 1 ? '1 challenge result' : `${tests} challenge results`] : []),
    ].join(' and ')
    hint.textContent =
      what === ''
        ? `${profile.name} has no recorded exercises.`
        : `Removes the ${what} ${profile.name} has recorded, with their progress and personal bests. The profile and exercise plans are kept.`
  }

  // --- The pop-up ---
  const dialog = el('dialog', 'popup')
  dialog.setAttribute('aria-labelledby', 'delete-data-title')
  dialog.setAttribute('aria-describedby', 'delete-data-text')
  const icon = el('span', 'welcome-icon problem')
  icon.append(renderIcon('alert', 'icon'))
  const title = el('h2', undefined, 'Are you sure?')
  title.id = 'delete-data-title'
  const text = el('p', undefined, 'This will remove all the recorded exercises you have completed and can not be undone.')
  text.id = 'delete-data-text'
  const error = el('p', 'error')
  error.setAttribute('role', 'alert')
  const no = el('button', undefined, 'No')
  no.type = 'button'
  no.autofocus = true // the safe choice, if Enter is pressed by accident
  const yes = iconButton('danger-fill', 'trash', 'Yes, delete')
  yes.type = 'button'
  const row = el('div', 'button-row')
  row.append(no, yes)
  dialog.append(icon, title, text, error, row)

  open.addEventListener('click', () => {
    error.textContent = ''
    status.textContent = ''
    dialog.showModal()
  })
  no.addEventListener('click', () => dialog.close())
  dialog.addEventListener('click', (event) => {
    if (event.target === dialog) dialog.close() // tapped outside the pop-up
  })
  yes.addEventListener('click', () => {
    try {
      deleteAllExerciseData(profile.id)
    } catch {
      error.textContent = "Couldn't delete the data. Please try again."
      return
    }
    dialog.close()
    update()
    status.textContent = 'All exercise data deleted.'
  })

  update()
  card.append(iconHeading('trash', 'Exercise data'), hint, open, status, dialog)
  container.append(card)
}
