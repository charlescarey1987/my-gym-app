// The "Who's training?" screen: pick a profile, add one, or delete one.

import { el } from '../dom.ts'
import { iconHeading, renderIcon } from '../icons.ts'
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

export const COLOURS = ['#4169e1', '#0e7f96', '#c2540a', '#7c3aed', '#0b815a', '#c7327c']

// Draws the screen into `container`. `onSelect` is called after a profile is chosen.
export function renderProfiles(container: HTMLElement, onSelect: () => void): void {
  container.replaceChildren()

  const profiles = getProfiles()

  container.classList.add('gate-page')
  container.append(el('h1', 'profiles-title', profiles.length > 0 ? "Who's training?" : 'Welcome!'))

  // --- List of existing profiles ---
  if (profiles.length === 0) {
    container.append(el('p', 'hint welcome-line', 'Make your profile and you are ready to go.'))
  }

  const list = el('ul', 'profile-grid')
  for (const profile of profiles) {
    const item = el('li', 'profile-tile')

    const choose = el('button', 'profile-pick')
    const label = el('span', 'profile-label')
    label.append(el('span', undefined, profile.name))
    if (profile.pinHash) {
      choose.setAttribute('aria-label', `${profile.name} (PIN needed)`)
      label.append(renderIcon('lock', 'icon'))
    }
    choose.append(renderAvatar(profile, 'large'), label)
    choose.addEventListener('click', () => {
      setActiveProfileId(profile.id)
      onSelect()
    })

    // Opens this profile's Settings (name, picture, delete).
    const settings = el('button', 'row-settings')
    settings.append(renderIcon('settings', 'icon'))
    settings.setAttribute('aria-label', `Settings for ${profile.name}`)
    settings.addEventListener('click', () => {
      setActiveProfileId(profile.id)
      navigate('settings')
      onSelect() // redraw (needed if the address was already #settings)
    })

    item.append(choose, settings)
    list.append(item)
  }

  // Shows the form below, which is only there from the start if nobody has a profile.
  if (profiles.length > 0) {
    const item = el('li', 'profile-tile')
    const add = el('button', 'profile-pick add-tile')
    const circle = el('span', 'add-circle')
    circle.append(renderIcon('plus', 'icon'))
    const label = el('span', 'profile-label')
    label.append(el('span', undefined, 'Add a profile'))
    add.append(circle, label)
    add.setAttribute('aria-expanded', 'false')
    add.addEventListener('click', () => {
      container.classList.remove('entering') // the form should appear at once
      form.hidden = !form.hidden
      add.setAttribute('aria-expanded', String(!form.hidden))
      if (form.hidden) return
      form.scrollIntoView({ block: 'center' })
      nameInput.focus({ preventScroll: true })
    })
    item.append(add)
    list.append(item)
  }
  container.append(list)

  // --- Add-profile form ---
  const form = el('form', 'card')
  form.hidden = profiles.length > 0
  form.append(iconHeading('user', profiles.length > 0 ? 'Add a profile' : 'Your profile'))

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

  const submit = el('button', 'primary', profiles.length > 0 ? 'Add profile' : "Let's go")
  submit.type = 'submit'
  const problem = el('p', 'error')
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

  form.append(picker.element, swatches, nameInput, submit, problem)
  container.append(form)

  // Lets you restore a backup even when there are no profiles yet.
  renderBackupCard(container, onSelect)

  renderSignOut(container)
}
