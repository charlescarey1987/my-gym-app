// The round profile picture: their photo if they have one, otherwise a
// coloured circle with the first letter of their name.

import { el } from '../dom.ts'
import { renderIcon } from '../icons.ts'
import { isValidPhoto } from '../photo.ts'

export type AvatarSize = 'medium' | 'large' | 'huge'

export function renderAvatar(
  look: { name: string; colour: string; photo?: string | null },
  size?: AvatarSize,
): HTMLElement {
  const avatar = el('span', size ? `avatar ${size}` : 'avatar')
  avatar.style.background = look.colour
  if (isValidPhoto(look.photo)) {
    const image = el('img')
    image.src = look.photo
    image.alt = ''
    avatar.append(image)
  } else {
    const letter = look.name.trim().charAt(0).toUpperCase()
    avatar.append(letter || renderIcon('user', 'icon')) // no name typed yet
  }
  return avatar
}
