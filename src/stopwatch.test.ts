import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { elapsedMs, formatElapsed, isRunning, reset, start, stop } from './stopwatch.ts'

beforeEach(() => {
  vi.useFakeTimers()
  reset() // the stopwatch lives at module level
})
afterEach(() => {
  vi.useRealTimers()
})

describe('stopwatch', () => {
  it('counts up while running, and holds its time when stopped', () => {
    start()
    vi.advanceTimersByTime(5_000)
    expect(elapsedMs()).toBe(5_000)
    stop()
    vi.advanceTimersByTime(5_000)
    expect(elapsedMs()).toBe(5_000)
    expect(isRunning()).toBe(false)
  })
  it('carries on from where it stopped', () => {
    start()
    vi.advanceTimersByTime(2_000)
    stop()
    vi.advanceTimersByTime(10_000)
    start()
    vi.advanceTimersByTime(3_000)
    expect(elapsedMs()).toBe(5_000)
  })
  it('pressing start twice does not lose time', () => {
    start()
    vi.advanceTimersByTime(2_000)
    start()
    expect(elapsedMs()).toBe(2_000)
  })
  it('reset goes back to zero and stops', () => {
    start()
    vi.advanceTimersByTime(2_000)
    reset()
    vi.advanceTimersByTime(2_000)
    expect(elapsedMs()).toBe(0)
    expect(isRunning()).toBe(false)
  })
})

describe('formatElapsed', () => {
  it('shows minutes, seconds and tenths, with hours when needed', () => {
    expect(formatElapsed(0)).toBe('0:00.0')
    expect(formatElapsed(83_450)).toBe('1:23.4')
    expect(formatElapsed(59_999)).toBe('0:59.9')
    expect(formatElapsed(3_723_400)).toBe('1:02:03.4')
  })
})
