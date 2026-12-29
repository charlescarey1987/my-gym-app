import { describe, expect, it } from 'vitest'
import { daysAgo, weekOf } from './dates.ts'

describe('daysAgo', () => {
  const from = new Date(2026, 11, 20) // 20 Dec 2026

  it('0 days ago is the same date', () => {
    expect(daysAgo(0, from)).toBe('2026-12-20')
  })

  it('counts back within a month', () => {
    expect(daysAgo(6, from)).toBe('2026-12-14')
  })

  it('crosses month and year boundaries', () => {
    expect(daysAgo(20, from)).toBe('2026-11-30')
    expect(daysAgo(365, from)).toBe('2025-12-20')
  })

  it('handles leap days', () => {
    expect(daysAgo(1, new Date(2028, 2, 1))).toBe('2028-02-29')
  })
})

describe('weekOf', () => {
  const week = ['2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03']

  it('runs Monday to Sunday, whichever day it is asked on', () => {
    expect(weekOf(new Date(2026, 11, 28))).toEqual(week)
    expect(weekOf(new Date(2027, 0, 3))).toEqual(week)
  })
})
