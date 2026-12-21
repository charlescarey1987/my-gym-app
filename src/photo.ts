// Profile pictures. A picked photo (from the camera or a file) is cropped to a
// square and shrunk to a small JPEG, then saved as text (a "data URL") inside
// the profile. Shrinking matters: a phone photo can be several megabytes, but
// browser storage is small and backups would become huge.

export const PHOTO_SIZE = 256 // pixels, width and height of the saved picture
export const MAX_PHOTO_LENGTH = 200_000 // characters; a 256px JPEG is around 20,000

const PHOTO_PATTERN = /^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/

// True only for a small JPEG data URL. Used before saving AND when reading a
// backup, because the text ends up in an <img src>, so it must be nothing else.
export function isValidPhoto(value: unknown): value is string {
  return typeof value === 'string' && value.length <= MAX_PHOTO_LENGTH && PHOTO_PATTERN.test(value)
}

// Something we can draw onto a canvas, plus its size.
interface Picture {
  source: CanvasImageSource
  width: number
  height: number
  close: () => void
}

async function openPicture(file: File): Promise<Picture> {
  // Preferred route: also applies the camera's rotation so photos aren't sideways.
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
      return { source: bitmap, width: bitmap.width, height: bitmap.height, close: () => bitmap.close() }
    } catch {
      // fall through to the older route below
    }
  }
  const url = URL.createObjectURL(file)
  try {
    const image = new Image()
    image.src = url
    await image.decode()
    return { source: image, width: image.naturalWidth, height: image.naturalHeight, close: () => {} }
  } finally {
    URL.revokeObjectURL(url)
  }
}

// Turns a picked file into a small square JPEG data URL. Throws an Error whose
// message is safe to show to the person.
export async function photoFromFile(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) throw new Error('That file is not a picture.')

  let picture: Picture
  try {
    picture = await openPicture(file)
  } catch {
    throw new Error("Couldn't read that picture. Try a JPEG or PNG.")
  }

  try {
    if (picture.width < 1 || picture.height < 1) throw new Error('empty')
    const canvas = document.createElement('canvas')
    canvas.width = PHOTO_SIZE
    canvas.height = PHOTO_SIZE
    const context = canvas.getContext('2d')
    if (!context) throw new Error('no canvas')

    // JPEG has no see-through areas, so put white behind transparent PNGs.
    context.fillStyle = '#ffffff'
    context.fillRect(0, 0, PHOTO_SIZE, PHOTO_SIZE)

    // Crop the biggest centred square, then scale it down.
    const side = Math.min(picture.width, picture.height)
    const sx = (picture.width - side) / 2
    const sy = (picture.height - side) / 2
    context.drawImage(picture.source, sx, sy, side, side, 0, 0, PHOTO_SIZE, PHOTO_SIZE)

    for (const quality of [0.85, 0.6]) {
      const dataUrl = canvas.toDataURL('image/jpeg', quality)
      if (isValidPhoto(dataUrl)) return dataUrl
    }
    throw new Error('too big')
  } catch {
    throw new Error("Couldn't use that picture. Try a different one.")
  } finally {
    picture.close()
  }
}
