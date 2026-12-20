import { describe, expect, it } from 'vitest'
import {
  formatDistance,
  formatPaceWithUnit,
  formatWeight,
  kgToUnit,
  kmToUnit,
  paceToUnit,
  unitsOf,
  unitToKg,
  unitToKm,
} from './units.ts'

describe('unitsOf', () => {
  it('defaults to kg and km when a profile has no setting (older profiles)', () => {
    expect(unitsOf({})).toEqual({ weight: 'kg', distance: 'km' })
  })

  it('uses the profile settings, and the two can differ', () => {
    expect(unitsOf({ weightUnit: 'kg', distanceUnit: 'mi' })).toEqual({ weight: 'kg', distance: 'mi' })
    expect(unitsOf({ weightUnit: 'lb' })).toEqual({ weight: 'lb', distance: 'km' })
  })
})

describe('weight conversion', () => {
  it('kg is unchanged', () => {
    expect(kgToUnit(60, 'kg')).toBe(60)
    expect(unitToKg(60, 'kg')).toBe(60)
  })

  it('converts between kg and lb', () => {
    expect(kgToUnit(100, 'lb')).toBeCloseTo(220.462, 3)
    expect(unitToKg(100, 'lb')).toBeCloseTo(45.3592, 4)
  })

  it('what you type in lb is shown back exactly, after saving as kg', () => {
    for (const lb of [45, 135, 142.5, 225, 315.25, 0.5]) {
      expect(formatWeight(unitToKg(lb, 'lb'), 'lb')).toBe(`${lb} lb`)
    }
  })

  it('0 stays 0 (bodyweight exercises)', () => {
    expect(unitToKg(0, 'lb')).toBe(0)
    expect(formatWeight(0, 'lb')).toBe('0 lb')
  })

  it('formatWeight rounds to two decimals', () => {
    expect(formatWeight(60, 'kg')).toBe('60 kg')
    expect(formatWeight(60, 'lb')).toBe('132.28 lb')
  })
})

describe('distance conversion', () => {
  it('km is unchanged', () => {
    expect(kmToUnit(5, 'km')).toBe(5)
    expect(unitToKm(5, 'km')).toBe(5)
  })

  it('converts between km and miles', () => {
    expect(kmToUnit(10, 'mi')).toBeCloseTo(6.2137, 4)
    expect(unitToKm(1, 'mi')).toBeCloseTo(1.6093, 4)
  })

  it('what you type in miles is shown back exactly, after saving as km', () => {
    for (const miles of [0.5, 1, 3.1, 6.2, 13.1, 26.2]) {
      expect(formatDistance(unitToKm(miles, 'mi'), 'mi')).toBe(`${miles} mi`)
    }
  })

  it('formatDistance rounds to two decimals', () => {
    expect(formatDistance(5, 'km')).toBe('5 km')
    expect(formatDistance(5, 'mi')).toBe('3.11 mi')
  })
})

describe('pace conversion', () => {
  it('min per km is unchanged in km', () => {
    expect(paceToUnit(5.5, 'km')).toBe(5.5)
    expect(formatPaceWithUnit(5.5, 'km')).toBe('5:30 /km')
  })

  it('min per mile is slower than min per km by the length of a mile', () => {
    expect(paceToUnit(5, 'mi')).toBeCloseTo(8.0467, 4)
    expect(formatPaceWithUnit(5, 'mi')).toBe('8:03 /mi')
  })

  it('a 5:00 min/km runner covers a mile in about 8:03', () => {
    // a mile is 1.609344 km, so 5 * 1.609344 = 8.04672 min = 8:03
    expect(formatPaceWithUnit(5, 'mi')).toContain('8:03')
  })
})
