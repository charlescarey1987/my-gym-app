// The Units card: choose kg or lb, and km or miles, for the current profile.
// Changing it only changes what's shown and what you type. Saved workouts are
// always stored in kg and km, so nothing is lost or re-rounded.

import { el } from '../dom.ts'
import { setProfileUnits } from '../storage.ts'
import type { DistanceUnit, Profile, WeightUnit } from '../types.ts'
import { unitsOf } from '../units.ts'

// A labelled dropdown with the given choices. `onChange` gets the chosen value.
function choice<T extends string>(
  label: string,
  options: { value: T; text: string }[],
  current: T,
  onChange: (value: T) => void,
): HTMLElement {
  const select = el('select')
  for (const option of options) {
    const node = el('option', undefined, option.text)
    node.value = option.value
    select.append(node)
  }
  select.value = current
  select.addEventListener('change', () => onChange(select.value as T))

  const field = el('label', 'field')
  field.append(el('span', undefined, label), select)
  return field
}

// `onChanged` runs after a change so the screen can redraw in the new units.
export function renderSettingsCard(container: HTMLElement, profile: Profile, onChanged: () => void): void {
  const units = unitsOf(profile)
  const card = el('section', 'card')
  card.append(el('h2', undefined, 'Units'))
  card.append(
    el('p', 'hint', `Used for ${profile.name}'s weights and distances. Your saved workouts are not changed, only how they are shown.`),
  )

  card.append(
    choice<WeightUnit>(
      'Weight',
      [
        { value: 'kg', text: 'Kilograms (kg)' },
        { value: 'lb', text: 'Pounds (lb)' },
      ],
      units.weight,
      (weight) => {
        setProfileUnits(profile.id, { ...units, weight })
        onChanged()
      },
    ),
    choice<DistanceUnit>(
      'Distance',
      [
        { value: 'km', text: 'Kilometres (km)' },
        { value: 'mi', text: 'Miles (mi)' },
      ],
      units.distance,
      (distance) => {
        setProfileUnits(profile.id, { ...units, distance })
        onChanged()
      },
    ),
  )
  container.append(card)
}
