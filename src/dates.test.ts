import { describe, expect, it } from 'vitest'
import { daysAgo } from './dates.ts'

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
