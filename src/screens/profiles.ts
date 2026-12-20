// The "Who's training?" screen: pick a profile, add one, or delete one.

import { el } from '../dom.ts'
import { renderBackupCard } from './backup.ts'
import {
  addProfile,
  deleteProfile,
  getProfiles,
  setActiveProfileId,
} from '../storage.ts'

const COLOURS = ['#4f8cff', '#ff6b6b', '#2ec4b6', '#ffb347', '#a77bff', '#ff7eb6']

// Draws the screen into `container`. `onSelect` is called after a profile is chosen.
export function renderProfiles(container: HTMLElement, onSelect: () => void): void {
  container.replaceChildren()

  const profiles = getProfiles()

  container.append(el('h1', undefined, "Who's training?"))

  // --- List of existing profiles ---
  if (profiles.length === 0) {
    container.append(el('p', 'hint', 'No profiles yet. Add yours below to get started.'))
  }

  const list = el('ul', 'profile-list')
  for (const profile of profiles) {
    const item = el('li', 'profile-item')

    const choose = el('button', 'profile-choose')
    const avatar = el('span', 'avatar', profile.name.charAt(0).toUpperCase())
    avatar.style.background = profile.colour
    choose.append(avatar, el('span', 'profile-name', profile.name))
    choose.addEventListener('click', () => {
      setActiveProfileId(profile.id)
      onSelect()
    })

    const remove = el('button', 'profile-delete', 'Delete')
    remove.setAttribute('aria-label', `Delete profile ${profile.name}`)
    remove.addEventListener('click', () => {
      const ok = confirm(
        `Delete "${profile.name}" and all of their workouts? This cannot be undone.`,
      )
      if (!ok) return
      deleteProfile(profile.id)
      renderProfiles(container, onSelect)
    })

    item.append(choose, remove)
    list.append(item)
  }
  container.append(list)

  // --- Add-profile form ---
  const form = el('form', 'card')
  form.append(el('h2', undefined, 'Add a profile'))

  const nameInput = el('input')
  nameInput.type = 'text'
  nameInput.placeholder = 'Name'
  nameInput.maxLength = 30
  nameInput.required = true
  nameInput.setAttribute('aria-label', 'Profile name')

  // Pick a colour: the colour after the last-used one, so profiles differ by default.
  let chosenColour = COLOURS[profiles.length % COLOURS.length]
  const swatches = el('div', 'swatches')
  const swatchButtons: HTMLButtonElement[] = []
  for (const colour of COLOURS) {
    const swatch = el('button', 'swatch')
    swatch.type = 'button'
    swatch.style.background = colour
    swatch.setAttribute('aria-label', `Colour ${colour}`)
    swatch.addEventListener('click', () => {
      chosenColour = colour
      refreshSwatches()
    })
    swatchButtons.push(swatch)
    swatches.append(swatch)
  }
  function refreshSwatches(): void {
    swatchButtons.forEach((b, i) =>
      b.classList.toggle('selected', COLOURS[i] === chosenColour),
    )
  }
  refreshSwatches()

  const submit = el('button', 'primary', 'Add profile')
  submit.type = 'submit'

  form.addEventListener('submit', (event) => {
    event.preventDefault()
    const name = nameInput.value.trim()
    if (!name) return
    const profile = addProfile(name, chosenColour)
    setActiveProfileId(profile.id)
    onSelect()
  })

  form.append(nameInput, swatches, submit)
  container.append(form)

  // Lets you restore a backup even when there are no profiles yet.
  renderBackupCard(container, onSelect)
}
