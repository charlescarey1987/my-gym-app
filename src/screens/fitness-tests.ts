// The "Physical challenges" on the Challenge page: a card for each one with a space
// for your result, your best, and your earlier results.

import { confetti } from '../animate.ts'
import { todayLocal } from '../dates.ts'
import { el } from '../dom.ts'
import { bestValue, FITNESS_TESTS, formatTest, readTest, type FitnessTest } from '../fitness-tests.ts'
import { describeDaysAgo, formatDate } from '../format.ts'
import { iconButton, renderIcon, renderTestBadge } from '../icons.ts'
import { addTestResult, deleteTestResult, getTestResults } from '../storage.ts'
import type { Profile } from '../types.ts'
import { unitsOf } from '../units.ts'

// What has been typed but not saved, and which lists are open. Kept here so a
// redraw (e.g. after a sync) doesn't lose them; leaving the page forgets them.
const typed = new Map<string, string[]>()
const open = new Set<string>()

export function renderFitnessTests(container: HTMLElement, profile: Profile, arrived: boolean): void {
  if (arrived) {
    typed.clear()
    open.clear()
  }
  container.append(el('h2', 'section-title', 'Physical challenges'))
  for (const test of FITNESS_TESTS) {
    const card = el('section', 'card flush test-card')
    drawTest(card, profile, test)
    container.append(card)
  }
}

function numberBox(test: FitnessTest, label: string, max: number, decimals = false): { field: HTMLElement; input: HTMLInputElement } {
  const input = el('input')
  input.type = 'number'
  input.inputMode = decimals ? 'decimal' : 'numeric' // phone number keypad
  input.min = '0'
  input.max = String(max)
  input.step = decimals ? 'any' : '1'
  input.setAttribute('aria-label', `${test.name}: ${label}`)
  const field = el('label', 'field')
  field.append(el('span', undefined, label), input)
  return { field, input }
}

// Fills the card in. Runs again after saving or removing a result, so only this
// card changes.
function drawTest(card: HTMLElement, profile: Profile, test: FitnessTest, message = '', celebrate = false): void {
  const { kind } = test
  const unit = unitsOf(profile).weight // chosen in Settings
  const results = getTestResults(profile.id).filter((r) => r.test === test.id) // newest first
  const best = bestValue(kind, results)
  const redraw = (text = '', isBest = false): void => drawTest(card, profile, test, text, isBest)

  // --- Name, last time and best ---
  const head = el('div', 'icon-row test-head')
  const text = el('div', 'icon-row-text')
  text.append(el('h3', undefined, test.name))
  head.append(renderTestBadge(kind), text)
  if (best === null) {
    text.append(el('div', 'hint', 'No result yet'))
  } else {
    text.append(el('div', 'hint', `Last: ${formatTest(kind, results[0].value, unit)} (${describeDaysAgo(results[0].date, todayLocal()).replace(/^[TY](?=oday|esterday)/, (c) => c.toLowerCase())})`))
    const bestBox = el('div', 'test-best')
    const value = el('span', 'test-best-value')
    value.append(renderIcon('trophy', 'icon trophy'), el('span', undefined, formatTest(kind, best, unit)))
    bestBox.append(el('span', 'stat-label', 'Best'), value)
    head.append(bestBox)
  }

  // --- The boxes ---
  const form = el('form', kind === 'longtime' ? 'test-form three' : 'test-form')
  form.noValidate = true // we show our own friendly error messages instead
  const boxes =
    kind === 'reps'
      ? [numberBox(test, 'How many?', 9999)]
      : kind === 'time' || kind === 'hold'
        ? [numberBox(test, 'Minutes', 999), numberBox(test, 'Seconds', 59)]
        : kind === 'longtime'
          ? [numberBox(test, 'Hours', 23), numberBox(test, 'Minutes', 59), numberBox(test, 'Seconds', 59)]
          : kind === 'grip'
            ? [numberBox(test, `Strength (${unit === 'lb' ? 'lbs' : 'kg'})`, 999, true)]
            : [numberBox(test, 'Meters', 9), numberBox(test, 'cm', 99)]
  const inputs = boxes.map((box) => box.input)
  inputs.forEach((input, i) => (input.value = typed.get(test.id)?.[i] ?? ''))
  form.append(...boxes.map((box) => box.field))

  const save = iconButton('primary', 'check', 'Save')
  save.type = 'submit'
  save.setAttribute('aria-label', `Save ${test.name}`)
  form.append(save)

  const error = el('p', 'error')
  error.setAttribute('role', 'alert')
  const status = el('p', celebrate ? 'success test-new-best' : 'success')
  status.setAttribute('role', 'status')

  form.addEventListener('input', () => {
    error.textContent = ''
    typed.set(test.id, inputs.map((input) => input.value))
  })
  form.addEventListener('submit', (event) => {
    event.preventDefault()
    status.textContent = ''
    // A box holding something that isn't a number reads as empty, so check that first.
    const value = inputs.some((input) => input.validity.badInput) ? 'Enter numbers only.' : readTest(kind, inputs.map((input) => input.value), unit)
    if (typeof value === 'string') {
      error.textContent = value
      return
    }
    try {
      addTestResult(profile.id, test.id, todayLocal(), value)
    } catch {
      error.textContent = "Couldn't save your result (the browser may be out of space)."
      return
    }
    typed.delete(test.id)
    const isBest = best !== null && value !== best && bestValue(kind, [{ value }, { value: best }]) === value
    redraw(`${isBest ? 'New personal best' : 'Saved'}: ${formatTest(kind, value, unit)}`, isBest)
    if (isBest) confetti()
  })

  card.replaceChildren(head, form, error, status)

  // --- Earlier results ---
  if (results.length > 0) {
    const past = el('details', 'test-past')
    past.open = open.has(test.id)
    past.addEventListener('toggle', () => {
      if (!past.isConnected) return
      if (past.open) open.add(test.id)
      else open.delete(test.id)
    })
    const list = el('ul')
    for (const result of results) {
      const item = el('li')
      const shown = formatTest(kind, result.value, unit)
      const remove = el('button', 'row-settings')
      remove.type = 'button'
      remove.append(renderIcon('trash', 'icon'))
      remove.setAttribute('aria-label', `Delete ${shown} from ${formatDate(result.date)}`)
      remove.addEventListener('click', () => {
        if (!confirm(`Delete this result?\n\n${test.name}: ${shown}, ${formatDate(result.date)}`)) return
        deleteTestResult(result.id)
        redraw('Result deleted.')
      })
      const value = el('span', result.value === best ? 'test-value best' : 'test-value', shown)
      item.append(el('span', 'hint', formatDate(result.date)), value, remove)
      list.append(item)
    }
    past.append(el('summary', undefined, results.length === 1 ? '1 result' : `${results.length} results`), list)
    card.append(past)
  }
  if (message) status.textContent = message
}
