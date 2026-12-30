import { describe, expect, it } from 'vitest'
import { groupDays, daysAgo, weekOf } from './dates.ts'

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

describe('groupDays', () => {
  it('keeps this month as dates, earlier months together, and earlier years by month', () => {
    const days = ['2026-12-29', '2026-12-01', '2026-11-30', '2026-11-02', '2026-09-15', '2025-12-31', '2025-12-30', '2025-03-01', '2024-12-05']
    expect(groupDays(days, '2026-12-30')).toEqual({
      thisMonth: ['2026-12-29', '2026-12-01'],
      months: [
        { month: '2026-11', days: ['2026-11-30', '2026-11-02'] },
        { month: '2026-09', days: ['2026-09-15'] },
      ],
      years: [
        { year: '2025', months: [{ month: '2025-12', days: ['2025-12-31', '2025-12-30'] }, { month: '2025-03', days: ['2025-03-01'] }] },
        { year: '2024', months: [{ month: '2024-12', days: ['2024-12-05'] }] },
      ],
    })
  })

  it('keeps December outside its year in January, and moves it there in February', () => {
    const days = ['2026-12-29', '2026-11-30']
    const december = { month: '2026-12', days: ['2026-12-29'] }
    const november = { month: '2026-11', days: ['2026-11-30'] }
    expect(groupDays(days, '2027-01-01')).toEqual({ thisMonth: [], months: [december], years: [{ year: '2026', months: [november] }] })
    expect(groupDays(days, '2027-02-01')).toEqual({ thisMonth: [], months: [], years: [{ year: '2026', months: [december, november] }] })
  })
})
