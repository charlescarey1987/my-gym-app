import { describe, expect, it } from 'vitest'
import { isValidPhoto, MAX_PHOTO_LENGTH } from './photo.ts'

const GOOD = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBD'

describe('isValidPhoto', () => {
  it('accepts a small JPEG data URL', () => {
    expect(isValidPhoto(GOOD)).toBe(true)
    expect(isValidPhoto(GOOD + '==')).toBe(true)
  })

  it('rejects anything that is not a JPEG data URL', () => {
    expect(isValidPhoto(undefined)).toBe(false)
    expect(isValidPhoto(null)).toBe(false)
    expect(isValidPhoto(42)).toBe(false)
    expect(isValidPhoto('')).toBe(false)
    expect(isValidPhoto('https://example.com/me.jpg')).toBe(false)
    expect(isValidPhoto('data:image/png;base64,AAAA')).toBe(false)
    expect(isValidPhoto('data:image/svg+xml;base64,AAAA')).toBe(false)
    expect(isValidPhoto('javascript:alert(1)')).toBe(false)
    expect(isValidPhoto('data:image/jpeg;base64,')).toBe(false)
  })

  it('rejects text that tries to break out of the image address', () => {
    expect(isValidPhoto(GOOD + '" onerror="x')).toBe(false)
    expect(isValidPhoto(GOOD + ' extra')).toBe(false)
    expect(isValidPhoto(GOOD + '\n')).toBe(false)
  })

  it('rejects a picture that is too big', () => {
    const big = 'data:image/jpeg;base64,' + 'A'.repeat(MAX_PHOTO_LENGTH)
    expect(isValidPhoto(big)).toBe(false)
  })
})
