import { describe, expect, it } from 'vitest'
import { bestValue, FITNESS_TESTS, formatTest, isTestId, isTestValue, readTest, testsByDay } from './fitness-tests.ts'

describe('physical tests', () => {
  it('every test has its own id', () => {
    expect(new Set(FITNESS_TESTS.map((t) => t.id)).size).toBe(FITNESS_TESTS.length)
    expect(isTestId('grip')).toBe(true)
    expect(isTestId('juggling')).toBe(false)
  })

  it('reads how many were done', () => {
    expect(readTest('reps', ['45'], 'kg')).toBe(45)
    for (const bad of ['', '0', '-3', '4.5', 'abc']) expect(typeof readTest('reps', [bad], 'kg')).toBe('string')
  })

  it('reads a time in minutes and seconds', () => {
    expect(readTest('time', ['10', '45'], 'kg')).toBe(645)
    expect(readTest('time', ['11', ''], 'kg')).toBe(660)
    for (const bad of [['', ''], ['0', '0'], ['10', '60'], ['10.5', '0'], ['-1', '30']]) expect(typeof readTest('time', bad, 'kg')).toBe('string')
  })

  it('reads a marathon in hours, minutes and seconds', () => {
    expect(readTest('longtime', ['3', '45', '30'], 'kg')).toBe(13530)
    expect(readTest('longtime', ['4', '', ''], 'kg')).toBe(14400)
    for (const bad of [['', '', ''], ['0', '0', '0'], ['3', '60', '0'], ['3', '10', '60'], ['24', '0', '0'], ['3.5', '', '']]) expect(typeof readTest('longtime', bad, 'kg')).toBe('string')
    expect(formatTest('longtime', 13530, 'kg')).toBe('3:45:30')
    expect(formatTest('longtime', 14405, 'kg')).toBe('4:00:05')
    expect(bestValue('longtime', [{ value: 14400 }, { value: 13530 }])).toBe(13530)
  })

  it('a longer plank is better', () => {
    expect(readTest('hold', ['2', '30'], 'kg')).toBe(150)
    expect(formatTest('hold', 150, 'kg')).toBe('2:30')
    expect(bestValue('hold', [{ value: 150 }, { value: 95 }])).toBe(150)
  })

  it('reads a grip strength in kg or lbs, and stores kg', () => {
    expect(readTest('grip', ['48.5'], 'kg')).toBe(48.5)
    const stored = readTest('grip', ['110'], 'lb') as number
    expect(stored).toBeCloseTo(49.895, 3)
    expect(formatTest('grip', stored, 'lb')).toBe('110 lbs')
    expect(formatTest('grip', 48.5, 'kg')).toBe('48.5 kg')
    for (const bad of ['', '0', '-5', 'abc', '1000']) expect(typeof readTest('grip', [bad], 'kg')).toBe('string')
  })

  it('reads a jump in meters and cm', () => {
    expect(readTest('jump', ['2', '15'], 'kg')).toBe(215)
    expect(readTest('jump', ['', '95'], 'kg')).toBe(95)
    for (const bad of [['0', '0'], ['2', '100'], ['2.5', ''], ['10', '0']]) expect(typeof readTest('jump', bad, 'kg')).toBe('string')
  })

  it('shows results', () => {
    expect(formatTest('reps', 1, 'kg')).toBe('1 rep')
    expect(formatTest('reps', 45, 'kg')).toBe('45 reps')
    expect(formatTest('time', 605, 'kg')).toBe('10:05')
    expect(formatTest('jump', 205, 'kg')).toBe('2 m 5 cm')
    expect(formatTest('jump', 10, 'kg')).toBe('10 cm')
  })

  it('the best is the quickest time, and the most of everything else', () => {
    const results = [{ value: 700 }, { value: 650 }, { value: 720 }]
    expect(bestValue('time', results)).toBe(650)
    expect(bestValue('reps', results)).toBe(720)
    expect(bestValue('reps', [])).toBeNull()
  })

  it('plots the best of each day, oldest first', () => {
    const result = (date: string, value: number) => ({ id: date + value, profileId: 'p', test: 'run-1.5mile' as const, date, value })
    const results = [result('2026-12-31', 700), result('2026-12-31', 645), result('2026-12-01', 720)]
    expect(testsByDay('time', results)).toEqual([{ date: '2026-12-01', value: 720 }, { date: '2026-12-31', value: 645 }])
    expect(testsByDay('reps', results).at(-1)?.value).toBe(700)
  })

  it('refuses damaged numbers', () => {
    for (const bad of [0, -1, NaN, Infinity, '5', null, 1e9]) expect(isTestValue(bad)).toBe(false)
    expect(isTestValue(48.5)).toBe(true)
  })
})
