// The physical challenges on the Challenge page (called "tests" in the code, and in
// the online database, because that was their first name): what each one measures, how to
// check what was typed, and how to show a result. No screen code here.

import { byDay, round2, type DayPoint } from './stats.ts'
import type { FitnessTestId, TestResult, WeightUnit } from './types.ts'
import { formatWeight, unitToKg } from './units.ts'

// What a result is, and how its number is STORED:
//   reps -> how many    grip -> kg    jump -> cm
//   time, longtime -> seconds, and quicker is better (longtime is typed with hours)
//   hold -> seconds, and longer is better
export type TestKind = 'reps' | 'time' | 'longtime' | 'hold' | 'grip' | 'jump'

export interface FitnessTest {
  id: FitnessTestId
  name: string
  kind: TestKind
}

// In the order the page lists them.
export const FITNESS_TESTS: FitnessTest[] = [
  { id: 'situps-2min', name: '2 Minute Sit-Ups', kind: 'reps' },
  { id: 'pressups-2min', name: '2 Minute Pressups', kind: 'reps' },
  { id: 'pullups-2min', name: '2 Minute Pull Ups', kind: 'reps' },
  { id: 'dips-2min', name: '2 Minute Dips', kind: 'reps' },
  { id: 'squats-2min', name: '2 Minute Squats', kind: 'reps' },
  { id: 'plank', name: 'Plank Endurance', kind: 'hold' },
  { id: 'run-1.5mile', name: '1.5 Mile Run', kind: 'time' },
  { id: 'marathon', name: 'Marathon', kind: 'longtime' },
  { id: 'grip', name: 'Grip Strength', kind: 'grip' },
  { id: 'standing-jump', name: 'Standing Jump', kind: 'jump' },
]

export function isTestId(value: unknown): value is FitnessTestId {
  return FITNESS_TESTS.some((t) => t.id === value)
}

// Is this a number a result could have? Used for files and the online database too.
export function isTestValue(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 && value < 100_000
}

// An empty box counts as 0, so "2 m" and no cm is fine.
const whole = (text: string, max: number): number | null => {
  const n = Number(text.trim())
  return Number.isInteger(n) && n >= 0 && n <= max ? n : null
}

// Is a lower number a better result?
export function lowerIsBetter(kind: TestKind): boolean {
  return kind === 'time' || kind === 'longtime'
}

// The text in a test's boxes -> the number to store, or a message saying what is wrong.
export function readTest(kind: TestKind, texts: string[], unit: WeightUnit): number | string {
  const [first = '', second = ''] = texts
  if (texts.every((text) => text.trim() === '')) return 'Enter your result first.'
  if (kind === 'reps') return whole(first, 9999) || 'Enter a whole number, 1 or more.'
  if (kind === 'grip') {
    const typed = Number(first)
    const kg = unitToKg(typed, unit)
    return typed <= 999 && kg > 0 ? kg : 'Enter your grip strength, greater than 0.'
  }
  if (kind === 'time' || kind === 'hold' || kind === 'longtime') {
    const withHours = kind === 'longtime'
    const [h, m, s] = withHours ? [first, second, texts[2] ?? ''] : ['0', first, second]
    const hours = whole(h, 23)
    const minutes = whole(m, withHours ? 59 : 999)
    const seconds = whole(s, 59)
    if (hours === null) return 'Hours must be a whole number from 0 to 23.'
    if (minutes === null) return withHours ? 'Minutes must be a whole number from 0 to 59.' : 'Minutes must be a whole number.'
    if (seconds === null) return 'Seconds must be a whole number from 0 to 59.'
    return hours * 3600 + minutes * 60 + seconds || 'Enter a time greater than 0.'
  }
  const metres = whole(first, 9)
  const cm = whole(second, 99)
  if (metres === null) return 'Meters must be a whole number from 0 to 9.'
  if (cm === null) return 'Centimeters must be a whole number from 0 to 99.'
  return metres * 100 + cm || 'Enter a distance greater than 0.'
}

// 645 seconds -> "10:45", 13530 seconds -> "3:45:30", 215 cm -> "2 m 15 cm"
export function formatTest(kind: TestKind, value: number, unit: WeightUnit): string {
  if (kind === 'reps') return value === 1 ? '1 rep' : `${value} reps`
  if (kind === 'time' || kind === 'hold' || kind === 'longtime') {
    const two = (n: number): string => String(n).padStart(2, '0')
    const total = Math.round(value)
    const minutes = Math.floor(total / 60)
    if (minutes < 60) return `${minutes}:${two(total % 60)}`
    return `${Math.floor(minutes / 60)}:${two(minutes % 60)}:${two(total % 60)}`
  }
  if (kind === 'grip') return formatWeight(value, unit).replace(/lb$/, 'lbs')
  if (value < 100) return `${round2(value)} cm`
  return `${Math.floor(value / 100)} m ${round2(value % 100)} cm`
}

// The best result: the quickest run, or the highest number for every other test.
export function bestValue(kind: TestKind, results: Pick<TestResult, 'value'>[]): number | null {
  if (results.length === 0) return null
  const values = results.map((r) => r.value)
  return lowerIsBetter(kind) ? Math.min(...values) : Math.max(...values)
}

// The best result of each day, oldest first, for the graphs on Progress.
export function testsByDay(kind: TestKind, results: TestResult[]): DayPoint[] {
  return byDay(results, (day) => bestValue(kind, day) ?? 0)
}
