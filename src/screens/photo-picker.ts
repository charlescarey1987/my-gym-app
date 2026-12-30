// A picture chooser used when adding a profile and in Settings: a preview plus
// "Take photo" (phone camera), "Choose file" and "Remove" buttons.

import { el } from '../dom.ts'
import { iconButton } from '../icons.ts'
import { photoFromFile } from '../photo.ts'
import { renderAvatar } from './avatar.ts'

export interface PhotoPicker {
  element: HTMLElement
  getPhoto(): string | null
  refresh(): void // redraw the preview (e.g. after the name or colour changed)
}

interface Options {
  // What the preview shows when there is no photo (the initial letter and colour).
  getLook: () => { name: string; colour: string }
  initial?: string | null
  // Called after a new picture is chosen or removed. May throw if saving fails;
  // the picker then goes back to the previous picture and says so.
  onChange?: (photo: string | null) => void
  successMessage?: string
}

function fileInput(label: string, camera: boolean): HTMLInputElement {
  const input = el('input')
  input.type = 'file'
  input.accept = 'image/*'
  // On a phone, "capture" opens the camera; elsewhere it behaves like a normal file chooser.
  if (camera) input.setAttribute('capture', 'user')
  input.hidden = true
  input.setAttribute('aria-label', label)
  return input
}

export function createPhotoPicker(options: Options): PhotoPicker {
  let photo = options.initial ?? null

  const root = el('div', 'photo-picker')
  const preview = el('div', 'photo-preview')
  const status = el('p', 'hint photo-status')
  status.setAttribute('role', 'status')

  const cameraInput = fileInput('Take a photo', true)
  const fileChooser = fileInput('Choose a picture file', false)

  const cameraButton = iconButton('', 'camera', 'Take photo')
  const fileButton = iconButton('', 'image', 'Choose file')
  const removeButton = iconButton('profile-delete', 'trash', 'Remove')
  for (const b of [cameraButton, fileButton, removeButton]) b.type = 'button'

  const buttons = el('div', 'photo-buttons')
  buttons.append(cameraButton, fileButton, removeButton)

  function refresh(): void {
    preview.replaceChildren(renderAvatar({ ...options.getLook(), photo }, 'huge'))
    removeButton.hidden = photo === null
  }

  // Applies a new picture, undoing it if the caller couldn't save it.
  function apply(next: string | null, message: string): void {
    const previous = photo
    photo = next
    try {
      options.onChange?.(next)
      status.textContent = message
    } catch {
      photo = previous
      status.textContent = "Couldn't save the picture (the browser may be out of space)."
    }
    refresh()
  }

  async function picked(input: HTMLInputElement): Promise<void> {
    const file = input.files?.[0]
    input.value = '' // so choosing the same file again still triggers a change
    if (!file) return
    status.textContent = 'Loading picture…'
    try {
      apply(await photoFromFile(file), options.successMessage ?? '')
    } catch (error) {
      status.textContent = error instanceof Error ? error.message : "Couldn't use that picture."
    }
  }

  cameraButton.addEventListener('click', () => cameraInput.click())
  fileButton.addEventListener('click', () => fileChooser.click())
  cameraInput.addEventListener('change', () => void picked(cameraInput))
  fileChooser.addEventListener('change', () => void picked(fileChooser))
  removeButton.addEventListener('click', () => apply(null, options.successMessage ? 'Picture removed.' : ''))

  root.append(preview, buttons, status, cameraInput, fileChooser)
  refresh()

  return { element: root, getPhoto: () => photo, refresh }
}
