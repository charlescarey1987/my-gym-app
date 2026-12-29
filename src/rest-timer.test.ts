import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { adjust, formatClock, fractionLeft, getState, start, stop, subscribe } from './rest-timer.ts'

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date('2026-12-20T10:00:00'))
})

afterEach(() => {
  stop() // the timer lives at module level, so reset it between tests
  vi.useRealTimers()
})

describe('rest timer', () => {
  it('starts idle', () => {
    expect(getState()).toEqual({ status: 'idle', remainingSeconds: 0 })
  })

  it('counts down from the chosen time', () => {
    start(90)
    expect(getState()).toEqual({ status: 'running', remainingSeconds: 90 })
    vi.advanceTimersByTime(30_000)
    expect(getState()).toEqual({ status: 'running', remainingSeconds: 60 })
  })

  it('rounds partial seconds up, so it never shows 0:00 while still running', () => {
    start(10)
    vi.advanceTimersByTime(9_400)
    expect(getState()).toEqual({ status: 'running', remainingSeconds: 1 })
  })

  it('finishes when the time is up', () => {
    start(60)
    vi.advanceTimersByTime(59_999)
    expect(getState().status).toBe('running')
    vi.advanceTimersByTime(1)
    expect(getState()).toEqual({ status: 'finished', remainingSeconds: 0 })
  })

  it('tells listeners when it starts, finishes and stops', () => {
    const listener = vi.fn()
    const unsubscribe = subscribe(listener)

    start(5) // 1
    vi.advanceTimersByTime(5_000) // 2 (finished)
    stop() // 3
    expect(listener).toHaveBeenCalledTimes(3)

    unsubscribe()
    start(5)
    expect(listener).toHaveBeenCalledTimes(3) // no longer listening
  })

  it('stop cancels a running rest, and it does not finish later', () => {
    start(30)
    stop()
    vi.advanceTimersByTime(60_000)
    expect(getState().status).toBe('idle')
  })

  it('stop dismisses the finished message', () => {
    start(5)
    vi.advanceTimersByTime(5_000)
    expect(getState().status).toBe('finished')
    stop()
    expect(getState().status).toBe('idle')
  })

  it('starting again replaces the previous rest', () => {
    start(60)
    vi.advanceTimersByTime(20_000)
    start(90)
    expect(getState()).toEqual({ status: 'running', remainingSeconds: 90 })
    vi.advanceTimersByTime(70_000) // the old 60 s timer would have fired by now
    expect(getState()).toEqual({ status: 'running', remainingSeconds: 20 })
  })

  it('adjust adds and removes time', () => {
    start(60)
    adjust(15)
    expect(getState().remainingSeconds).toBe(75)
    adjust(-15)
    adjust(-15)
    expect(getState().remainingSeconds).toBe(45)
    vi.advanceTimersByTime(45_000)
    expect(getState().status).toBe('finished')
  })

  it('removing more time than is left ends the rest', () => {
    start(10)
    adjust(-15)
    expect(getState().status).toBe('finished')
  })

  it('knows how much of the rest is left, also after adding time', () => {
    expect(fractionLeft()).toBe(0)
    start(60)
    expect(fractionLeft()).toBe(1)
    vi.advanceTimersByTime(30_000)
    expect(fractionLeft()).toBe(0.5)
    adjust(60) // 90 s left: more than it started with, so full again
    expect(fractionLeft()).toBe(1)
  })

  it('adjust does nothing when no rest is running', () => {
    adjust(15)
    expect(getState().status).toBe('idle')
  })

  it('catches up if the page was frozen past the end time', () => {
    start(30)
    vi.setSystemTime(new Date('2026-12-20T10:05:00')) // 5 minutes later, no timers ran
    expect(getState().status).toBe('finished')
  })
})

describe('formatClock', () => {
  it('shows minutes:seconds', () => {
    expect(formatClock(90)).toBe('1:30')
    expect(formatClock(60)).toBe('1:00')
    expect(formatClock(5)).toBe('0:05')
    expect(formatClock(0)).toBe('0:00')
    expect(formatClock(-3)).toBe('0:00')
  })
})
