// The Units card: two toggles, Weights and Cardio, each switching between
// Metric and Imperial for the current profile. Changing it only changes what's
// shown and what you type. Saved workouts are always stored in kg and km, so
// nothing is lost or re-rounded.

import { el } from '../dom.ts'
import { iconHeading } from '../icons.ts'
import { getProfiles, setProfileUnits } from '../storage.ts'
import type { Profile } from '../types.ts'
import { unitsOf } from '../units.ts'

type System = 'metric' | 'imperial'

// A two-button switch. `current` is the system shown as selected at the start.
function toggle(label: string, metricText: string, imperialText: string, current: System, onChange: (s: System) => void): HTMLElement {
  const group = el('div', 'toggle')
  group.setAttribute('role', 'group')
  group.setAttribute('aria-label', label)

  const buttons: [System, HTMLButtonElement][] = [
    ['metric', el('button', 'toggle-option', metricText)],
    ['imperial', el('button', 'toggle-option', imperialText)],
  ]
  function show(selected: System): void {
    for (const [system, button] of buttons) {
      button.classList.toggle('selected', system === selected)
      button.setAttribute('aria-pressed', String(system === selected))
    }
  }
  for (const [system, button] of buttons) {
    button.type = 'button'
    button.addEventListener('click', () => {
      show(system)
      onChange(system)
    })
    group.append(button)
  }
  show(current)

  const field = el('div', 'field')
  field.append(el('span', undefined, label), group)
  return field
}

export function renderUnitsCard(container: HTMLElement, profile: Profile): void {
  // Always read the saved profile, so the two toggles never overwrite each other.
  const latest = (): Profile => getProfiles().find((p) => p.id === profile.id) ?? profile
  const units = unitsOf(latest())

  const card = el('section', 'card')
  card.append(iconHeading('scale', 'Units'))
  card.append(
    el('p', 'hint', `Used for ${profile.name}'s weights and distances. Your saved workouts are not changed, only how they are shown.`),
  )

  card.append(
    toggle('Weights', 'Metric (kg)', 'Imperial (lb)', units.weight === 'lb' ? 'imperial' : 'metric', (system) => {
      setProfileUnits(profile.id, { ...unitsOf(latest()), weight: system === 'imperial' ? 'lb' : 'kg' })
    }),
    toggle('Cardio', 'Metric (km)', 'Imperial (mi)', units.distance === 'mi' ? 'imperial' : 'metric', (system) => {
      setProfileUnits(profile.id, { ...unitsOf(latest()), distance: system === 'imperial' ? 'mi' : 'km' })
    }),
  )
  container.append(card)
}
