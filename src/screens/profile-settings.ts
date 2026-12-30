// The Settings screen (reached from the bottom of Home): change this
// profile's name and picture.

import { el } from '../dom.ts'
import { iconHeading } from '../icons.ts'
import { navigate } from '../router.ts'
import { deleteProfile, getProfiles, MAX_PROFILE_NAME_LENGTH, updateProfile } from '../storage.ts'
import type { Profile } from '../types.ts'
import { renderBackupCard } from './backup.ts'
import { renderDeleteCard } from './delete-card.ts'
import { renderExerciseDataCard } from './exercise-data-card.ts'
import { renderUnitsCard } from './settings.ts'
import { renderPrivacyCard } from './privacy-card.ts'
import { renderSyncCard } from './sync-card.ts'
import { createPhotoPicker } from './photo-picker.ts'

export function renderProfileSettings(container: HTMLElement, profile: Profile, onDataChanged: () => void): void {
  container.classList.add('settings-page')
  const back = el('button', 'back', '← Back to Home')
  back.addEventListener('click', () => navigate('home'))
  const title = el('div', 'progress-title')
  title.append(el('h1', undefined, 'Settings'))
  container.append(back, title)

  // --- Picture and name ---
  const card = el('section', 'card profile-card')
  const nameForm = el('form', 'edit-form')

  const nameInput = el('input')
  nameInput.type = 'text'
  nameInput.value = profile.name
  nameInput.maxLength = MAX_PROFILE_NAME_LENGTH
  nameInput.required = true
  nameInput.setAttribute('aria-label', 'Profile name')

  const save = el('button', 'primary', 'Save')
  save.type = 'submit'
  save.setAttribute('aria-label', 'Save name')
  const nameStatus = el('p', 'hint')
  nameStatus.setAttribute('role', 'status')

  nameForm.addEventListener('submit', (event) => {
    event.preventDefault()
    const name = nameInput.value.trim()
    if (!name) {
      nameStatus.textContent = 'Please type a name.'
      return
    }
    try {
      updateProfile(profile.id, { name })
      nameInput.value = name
      nameStatus.textContent = 'Name saved.'
      picker.refresh() // the letter shown when there's no photo may have changed
    } catch {
      nameStatus.textContent = "Couldn't save the name (the browser may be out of space)."
    }
  })

  const nameRow = el('div', 'name-row')
  nameRow.append(nameInput, save)
  nameForm.append(nameRow, nameStatus)

  const picker = createPhotoPicker({
    getLook: () => ({
      name: nameInput.value || profile.name,
      colour: getProfiles().find((p) => p.id === profile.id)?.colour ?? profile.colour,
    }),
    initial: profile.photo,
    onChange: (photo) => updateProfile(profile.id, { photo }),
    successMessage: 'Picture saved.',
  })
  card.append(iconHeading('user', 'Your profile'), picker.element, nameForm)
  container.append(card)
  renderUnitsCard(container, profile)
  renderPrivacyCard(container, profile)
  renderSyncCard(container)
  renderBackupCard(container, onDataChanged)
  renderExerciseDataCard(container, profile)

  // --- Delete (two steps: the button, then a warning to confirm) ---
  renderDeleteCard(container, {
    title: 'Delete profile',
    hint: 'Removes this profile and everything saved for it.',
    buttonLabel: 'Delete profile',
    warning: 'Are you sure you want to Delete your profile. This will remove all related data',
    onConfirm: () => {
      navigate('home') // so the next profile chosen doesn't land on Settings
      deleteProfile(profile.id) // also removes their workouts and templates
    },
  })
}