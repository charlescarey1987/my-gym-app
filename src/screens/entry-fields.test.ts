import { describe, expect, it } from 'vitest'
import { unitToKg } from '../units.ts'
import { chooseStored } from './entry-fields.ts'

describe('chooseStored (editing must not nudge saved numbers)', () => {
  // 60 kg is shown as 132.28 lb. Converting "132.28 lb" back gives 60.0012 kg.
  it('the problem it solves: rounded display text does not convert back exactly', () => {
    expect(unitToKg(132.28, 'lb')).not.toBe(60)
  })

  it('keeps the original value when the box was not touched', () => {
    expect(chooseStored('132.28', '132.28', 60, unitToKg(132.28, 'lb'))).toBe(60)
  })

  it('uses the typed value when the box was changed', () => {
    expect(chooseStored('135', '132.28', 60, unitToKg(135, 'lb'))).toBe(unitToKg(135, 'lb'))
  })

  it('uses the typed value for a new entry (nothing was filled in)', () => {
    expect(chooseStored('100', null, null, 100)).toBe(100)
  })

  it('what counts is the text in the box, not the keystrokes: retyping the same number is unchanged', () => {
    expect(chooseStored('132.28', '132.28', 60, 60.0012)).toBe(60)
  })
})
