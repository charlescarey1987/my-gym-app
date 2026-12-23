// The "Who's training?" screen: pick a profile, add one, or delete one.

import { el } from '../dom.ts'
import { navigate } from '../router.ts'
import { renderAvatar } from './avatar.ts'
import { renderBackupCard } from './backup.ts'
import { createPhotoPicker } from './photo-picker.ts'
import { renderSignOut } from './sign-out.ts'
import {
  addProfile,
  getProfiles,
  MAX_PROFILE_NAME_LENGTH,
  setActiveProfileId,
} from '../storage.ts'

export const COLOURS = ['#255f63', '#d87b65', '#ecb865', '#695356', '#3e8a8f', '#e9a091']

// Draws the screen into `container`. `onSelect` is called after a profile is chosen.
export function renderProfiles(container: HTMLElement, onSelect: () => void): void {
  container.replaceChildren()

  const profiles = getProfiles()

  container.append(el('h1', 'profiles-title', "Who's training?"))

  // --- List of existing profiles ---
  if (profiles.length === 0) {
    container.append(el('p', 'hint', 'No profiles yet. Add yours below to get started.'))
  }

  const list = el('ul', 'profile-list')
  for (const profile of profiles) {
    const item = el('li', 'profile-item')

    const choose = el('button', 'profile-choose')
    choose.append(renderAvatar(profile, 'large'), el('span', 'profile-name', profile.name))
    choose.addEventListener('click', () => {
      setActiveProfileId(profile.id)
      onSelect()
    })

    // The cog opens this profile's Settings (name, picture, delete).
    const cog = el('button', 'profile-cog', '⚙️')
    cog.setAttribute('aria-label', `Settings for ${profile.name}`)
    cog.addEventListener('click', () => {
      setActiveProfileId(profile.id)
      navigate('settings')
      onSelect() // redraw (needed if the address was already #settings)
    })

    item.append(choose, cog)
    list.append(item)
  }
  container.append(list)

  // --- Add-profile form ---
  const form = el('form', 'card')
  form.append(el('h2', undefined, 'Add a profile'))

  const nameInput = el('input')
  nameInput.type = 'text'
  nameInput.placeholder = 'Name'
  nameInput.maxLength = MAX_PROFILE_NAME_LENGTH
  nameInput.required = true
  nameInput.setAttribute('aria-label', 'Profile name')
  nameInput.addEventListener('input', () => picker.refresh())

  // Optional picture, from the phone camera or a file.
  let chosenColour = COLOURS[profiles.length % COLOURS.length]
  const picker = createPhotoPicker({
    getLook: () => ({ name: nameInput.value, colour: chosenColour }),
  })

  // Pick a colour: the colour after the last-used one, so profiles differ by default.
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
      picker.refresh()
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
  const problem = el('p', 'hint')
  problem.setAttribute('role', 'alert')

  form.addEventListener('submit', (event) => {
    event.preventDefault()
    const name = nameInput.value.trim()
    if (!name) return
    try {
      const profile = addProfile(name, chosenColour, picker.getPhoto())
      setActiveProfileId(profile.id)
      onSelect()
    } catch {
      problem.textContent = "Couldn't save the profile (the browser may be out of space)."
    }
  })

  form.append(nameInput, el('p', 'hint', 'Picture (optional)'), picker.element, swatches, submit, problem)
  container.append(form)

  // Lets you restore a backup even when there are no profiles yet.
  renderBackupCard(container, onSelect)

  renderSignOut(container)
}
