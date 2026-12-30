// The "PIN lock" card on Settings: an optional PIN for this profile.

import { el } from '../dom.ts'
import { iconHeading } from '../icons.ts'
import { createPin, markLocked, markUnlocked, PIN_PATTERN, PIN_RULE, verifyPin } from '../pin.ts'
import { getProfiles, setProfilePin } from '../storage.ts'
import type { Profile } from '../types.ts'

function pinInput(label: string): HTMLInputElement {
  const input = el('input')
  input.type = 'password'
  input.inputMode = 'numeric'
  input.autocomplete = 'off'
  input.maxLength = 8
  input.placeholder = label
  input.setAttribute('aria-label', label)
  return input
}

export function renderPrivacyCard(container: HTMLElement, profile: Profile): void {
  // Folded away to one line that says whether the PIN is on.
  const card = el('details', 'card fold-card')
  const summary = el('summary')
  const state = el('span', 'state-pill')
  summary.append(iconHeading('lock', 'PIN lock'), state)
  const pinArea = el('div', 'fold-body')
  card.append(summary, pinArea)

  // Redrawn after each change.
  function drawPin(done = ''): void {
    const current = getProfiles().find((p) => p.id === profile.id) ?? profile
    pinArea.replaceChildren()
    state.textContent = current.pinHash ? 'On' : 'Off'
    state.classList.toggle('on', Boolean(current.pinHash))
    const status = el('p', 'hint', done)
    status.setAttribute('role', 'status')
    const form = el('form', 'edit-form')

    if (!current.pinHash) {
      const a = pinInput('New PIN')
      const b = pinInput('Type it again')
      const go = el('button', 'primary', 'Set PIN')
      go.type = 'submit'
      form.append(a, b, go, status)
      form.addEventListener('submit', async (event) => {
        event.preventDefault()
        if (!PIN_PATTERN.test(a.value)) return void (status.textContent = PIN_RULE)
        if (a.value !== b.value) return void (status.textContent = 'The two PINs are different.')
        go.disabled = true
        setProfilePin(profile.id, await createPin(a.value))
        markUnlocked(profile.id) // you just set it, so no need to ask this session
        drawPin('PIN set.')
      })
      pinArea.append(
        el('p', 'hint', 'Asks for this PIN whenever someone opens your profile. It keeps casual snoopers out, but anyone signed in to the same account could get around it, so it is not strong security. Do not reuse a PIN you use elsewhere.'),
        form,
      )
      return
    }

    const old = pinInput('Current PIN')
    const next = pinInput('New PIN (leave empty to remove)')
    const go = el('button', 'primary', 'Change or remove PIN')
    go.type = 'submit'
    form.append(old, next, go, status)
    form.addEventListener('submit', async (event) => {
      event.preventDefault()
      go.disabled = true
      if (!(await verifyPin(current, old.value))) {
        status.textContent = 'The current PIN is not right.'
        go.disabled = false
        return
      }
      if (next.value === '') {
        setProfilePin(profile.id, null)
        markLocked(profile.id)
        drawPin('PIN removed.')
      } else if (PIN_PATTERN.test(next.value)) {
        setProfilePin(profile.id, await createPin(next.value))
        drawPin('PIN changed.')
      } else {
        status.textContent = PIN_RULE
        go.disabled = false
      }
    })
    pinArea.append(form)
  }
  drawPin()

  container.append(card)
}
