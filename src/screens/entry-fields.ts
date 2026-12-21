// The number boxes for one workout entry (used by both the Log form and the
// Edit form):
//   Cardio     -> distance, time, difficulty
//   Weights    -> weight, reps, sets
//   Body weight -> reps, sets

import { el } from '../dom.ts'
import { round2 } from '../stats.ts'
import { MAX_DIFFICULTY, type BodyweightEntry, type CardioEntry, type Entry, type ExerciseType, type WeightsEntry } from '../types.ts'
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
    const reps = numberField({ label: 'Repetitions', min: 1, step: '1', whole: true })
    const sets = numberField({ label: 'Sets', min: 1, step: '1', whole: true })

    if (start) {
      reps.input.value = String(start.reps)
      sets.input.value = String(start.sets)
    }

    return {
      elements: [reps.wrapper, sets.wrapper],
      read: () => {
        const repCount = reps.input.valueAsNumber
        const setCount = sets.input.valueAsNumber
        if (!Number.isInteger(repCount) || repCount < 1) return 'Repetitions must be a whole number, 1 or more.'
        if (!Number.isInteger(setCount) || setCount < 1) return 'Sets must be a whole number, 1 or more.'
        return { type: 'bodyweight', reps: repCount, sets: setCount }
      },
    }
  }

  const start = initial?.type === 'weights' ? initial : null
  const weight = numberField({ label: `Weight (${units.weight})`, min: 0, step: 'any' })
  const reps = numberField({ label: 'Repetitions', min: 1, step: '1', whole: true })
  const sets = numberField({ label: 'Sets', min: 1, step: '1', whole: true })

  if (start) {
    weight.input.value = String(round2(kgToUnit(start.weightKg, units.weight)))
    reps.input.value = String(start.reps)
    sets.input.value = String(start.sets)
  }
  const filledWeight = start ? weight.input.value : null

  return {
    elements: [weight.wrapper, reps.wrapper, sets.wrapper],
    read: () => {
      const typedWeight = weight.input.valueAsNumber
      const repCount = reps.input.valueAsNumber
      const setCount = sets.input.valueAsNumber
      if (!(typedWeight >= 0)) return 'Enter a weight (0 or more).'
      if (!Number.isInteger(repCount) || repCount < 1) return 'Repetitions must be a whole number, 1 or more.'
      if (!Number.isInteger(setCount) || setCount < 1) return 'Sets must be a whole number, 1 or more.'
      // Always saved in kg.
      const weightKg = chooseStored(
        weight.input.value,
        filledWeight,
        start?.weightKg ?? null,
        unitToKg(typedWeight, units.weight),
      )
      return { type: 'weights', weightKg, reps: repCount, sets: setCount }
    },
  }
}
