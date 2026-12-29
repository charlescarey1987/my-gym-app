// The number boxes for one workout entry (used by both the Log form and the
// Edit form):
//   Cardio     -> distance, time, difficulty
//   Weights    -> the weight and reps of each set, with a button to add sets
//   Body weight -> the same, without the weight

import { el } from '../dom.ts'
import { round2 } from '../stats.ts'
import { fromSetReps, fromSets, MAX_DIFFICULTY, toSetReps, toSets, type BodyweightEntry, type CardioEntry, type Entry, type ExerciseType, type WeightsEntry, type WeightsSet } from '../types.ts'
import { kgToUnit, kmToUnit, unitToKg, unitToKm, type Units } from '../units.ts'

// The numbers typed into the form, before we add who/what/when.
// (Spelled out per type so TypeScript keeps the fields of each type apart.)
export type EntryValues =
  | Omit<CardioEntry, 'id' | 'profileId' | 'exerciseId' | 'date' | 'notes'>
  | Omit<WeightsEntry, 'id' | 'profileId' | 'exerciseId' | 'date' | 'notes'>
  | Omit<BodyweightEntry, 'id' | 'profileId' | 'exerciseId' | 'date' | 'notes'>

export interface EntryFields {
  elements: HTMLElement[] // the labelled inputs, ready to put on the page
  read: () => EntryValues | string // the checked values, or a message saying what's wrong
  // The text in every box, exactly as typed, and a way to put it back.
  getTexts: () => string[]
  setTexts: (texts: string[]) => void
}

// getTexts / setTexts for a fixed list of boxes.
function textsOf(...inputs: HTMLInputElement[]): Pick<EntryFields, 'getTexts' | 'setTexts'> {
  return {
    getTexts: () => inputs.map((input) => input.value),
    setTexts: (texts) => inputs.forEach((input, i) => (input.value = texts[i] ?? '')),
  }
}

// "Set 1" with its Weight and Reps boxes below, then "Set 2"..., and buttons to
// add a set or remove the last one. The texts are [weight, reps] for each set in turn.
// Pass null for the units to leave out the weight; the texts are then just the reps.
function setsField(units: Units | null, initial: string[]): Pick<EntryFields, 'getTexts' | 'setTexts'> & { element: HTMLElement } {
  const element = el('div', 'sets')
  const rows = el('div', 'sets')
  const add = el('button', undefined, '+ Add set')
  add.type = 'button'
  const remove = el('button', undefined, '− Remove set')
  remove.type = 'button'
  const buttons = el('div', 'button-row')
  buttons.append(remove, add)
  element.append(rows, buttons)

  const getTexts = (): string[] => [...rows.querySelectorAll('input')].map((input) => input.value)

  const perSet = units ? 2 : 1 // boxes in each set

  // Adds a set filled with the given texts, and returns its boxes.
  function addSet(texts: string[]): HTMLInputElement[] {
    const name = `Set ${rows.childElementCount + 1}`
    const set = el('div', 'set')
    set.setAttribute('role', 'group')
    set.setAttribute('aria-label', name)
    const fields = [numberField({ label: 'Reps', min: 1, step: '1', whole: true })]
    if (units) fields.unshift(numberField({ label: `Weight (${units.weight})`, min: 0, step: 'any' }))
    fields.forEach((field, i) => (field.input.value = texts[i] ?? ''))
    const boxes = el('div', 'set-boxes')
    boxes.append(...fields.map((field) => field.wrapper))
    set.append(el('div', 'set-name', name), boxes)
    rows.append(set)
    remove.hidden = rows.childElementCount < 2
    return fields.map((field) => field.input)
  }
  function setTexts(texts: string[]): void {
    rows.replaceChildren()
    for (let i = 0; i < Math.max(texts.length, 1); i += perSet) addSet(texts.slice(i, i + perSet))
  }
  // Tells the page something was typed, so an unsaved template workout remembers it.
  const changed = (): void => void element.dispatchEvent(new Event('input', { bubbles: true }))

  add.addEventListener('click', () => {
    // Start from the last set's weight, as it is often the same.
    const lastWeight = units ? (getTexts().at(-2) ?? '') : ''
    const boxes = addSet([lastWeight])
    rows.lastElementChild?.classList.add('just-added') // slides in
    boxes.find((box) => box.value === '')?.focus()
    changed()
  })
  remove.addEventListener('click', () => {
    rows.lastElementChild?.remove()
    remove.hidden = rows.childElementCount < 2
    changed()
  })

  setTexts(initial)
  return { element, getTexts, setTexts }
}

interface NumberFieldOptions {
  label: string
  min: number
  max?: number
  step: string // 'any' allows decimals, '1' whole numbers only
  whole?: boolean
}

// A labelled number input. Returns the wrapper to display and the input to read.
function numberField(options: NumberFieldOptions): { wrapper: HTMLElement; input: HTMLInputElement } {
  const wrapper = el('label', 'field')
  wrapper.append(el('span', undefined, options.label))

  const input = el('input')
  input.type = 'number'
  input.inputMode = options.whole ? 'numeric' : 'decimal' // phone number keypad
  input.min = String(options.min)
  if (options.max !== undefined) input.max = String(options.max)
  input.step = options.step
  input.required = true
  wrapper.append(input)

  return { wrapper, input }
}

// When editing, a weight or distance is shown rounded (60 kg -> "132.28" lb).
// Converting that rounded text back would nudge the saved value (to 60.0012 kg),
// so if the box still holds exactly what we filled in, keep the original value.
export function chooseStored(
  currentText: string,
  filledText: string | null,
  original: number | null,
  fromTyped: number,
): number {
  return filledText !== null && original !== null && currentText === filledText ? original : fromTyped
}

// Builds the boxes for an exercise type. Pass `initial` to pre-fill them from a
// saved entry (editing); leave it out for an empty form (logging).
export function buildEntryFields(type: ExerciseType, units: Units, initial?: Entry): EntryFields {
  if (type === 'cardio') {
    const start = initial?.type === 'cardio' ? initial : null
    const distance = numberField({ label: `Distance (${units.distance})`, min: 0.01, step: 'any' })
    const duration = numberField({ label: 'Time (minutes)', min: 0.1, step: 'any' })
    const difficulty = numberField({ label: `Difficulty Setting (1-${MAX_DIFFICULTY})`, min: 1, max: MAX_DIFFICULTY, step: '1', whole: true })

    if (start) {
      distance.input.value = String(round2(kmToUnit(start.distanceKm, units.distance)))
      duration.input.value = String(start.durationMin)
      difficulty.input.value = String(start.difficulty)
    }
    const filledDistance = start ? distance.input.value : null

    return {
      elements: [distance.wrapper, duration.wrapper, difficulty.wrapper],
      ...textsOf(distance.input, duration.input, difficulty.input),
      read: () => {
        const typedDistance = distance.input.valueAsNumber
        const durationMin = duration.input.valueAsNumber
        const level = difficulty.input.valueAsNumber
        if (!(typedDistance > 0)) return 'Enter a distance greater than 0.'
        if (!(durationMin > 0)) return 'Enter a time greater than 0.'
        if (!Number.isInteger(level) || level < 1 || level > MAX_DIFFICULTY) return `Difficulty setting must be a whole number from 1 to ${MAX_DIFFICULTY}.`
        // Always saved in km.
        const distanceKm = chooseStored(
          distance.input.value,
          filledDistance,
          start?.distanceKm ?? null,
          unitToKm(typedDistance, units.distance),
        )
        if (!(distanceKm > 0)) return 'That distance is too small.'
        return { type: 'cardio', distanceKm, durationMin, difficulty: level }
      },
    }
  }

  if (type === 'bodyweight') {
    const start = initial?.type === 'bodyweight' ? initial : null
    const sets = setsField(null, start ? toSetReps(start).map(String) : [])

    return {
      elements: [sets.element],
      getTexts: sets.getTexts,
      setTexts: sets.setTexts,
      read: () => {
        const list = sets.getTexts().map(Number) // an empty box counts as 0
        const wrong = list.findIndex((reps) => !Number.isInteger(reps) || reps < 1)
        if (wrong >= 0) return `Set ${wrong + 1}: reps must be a whole number, 1 or more.`
        return { type: 'bodyweight', ...fromSetReps(list) }
      },
    }
  }

  const start = initial?.type === 'weights' ? initial : null
  // The saved weight behind each filled-in text, so rounding can't nudge it (see chooseStored).
  const filled = new Map<string, number>()
  const texts = (start ? toSets(start) : []).flatMap((s) => {
    const weightText = String(round2(kgToUnit(s.weightKg, units.weight)))
    filled.set(weightText, s.weightKg)
    return [weightText, String(s.reps)]
  })
  const sets = setsField(units, texts)

  return {
    elements: [sets.element],
    getTexts: sets.getTexts,
    setTexts: sets.setTexts,
    read: () => {
      const typed = sets.getTexts()
      const list: WeightsSet[] = []
      for (let i = 0; i < typed.length; i += 2) {
        const [weightText, repsText] = [typed[i], typed[i + 1]]
        const reps = Number(repsText)
        if (weightText === '' || !(Number(weightText) >= 0)) return `Set ${i / 2 + 1}: enter a weight (0 or more).`
        if (!Number.isInteger(reps) || reps < 1) return `Set ${i / 2 + 1}: reps must be a whole number, 1 or more.`
        // Always saved in kg.
        list.push({ weightKg: filled.get(weightText) ?? unitToKg(Number(weightText), units.weight), reps })
      }
      return { type: 'weights', ...fromSets(list) }
    },
  }
}
