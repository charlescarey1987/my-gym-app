// The "Privacy" card on Settings: an optional PIN for this profile, and whether
// other profiles may view its workouts (read-only).

import { el } from '../dom.ts'
import { createPin, markLocked, markUnlocked, PIN_PATTERN, PIN_RULE, verifyPin } from '../pin.ts'
import { getProfiles, setProfilePin, setProfileShared } from '../storage.ts'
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
  const card = el('section', 'card')
  card.append(el('h2', undefined, 'Privacy'))

  // --- Sharing ---
  const share = el('label', 'skip-toggle')
  const box = el('input')
  box.type = 'checkbox'
  box.checked = profile.shared !== false
  box.addEventListener('change', () => {
    setProfileShared(profile.id, box.checked)
    shareHint.textContent = box.checked
      ? 'Other profiles can view your workouts, but not change them.'
      : 'Other profiles cannot see your workouts.'
  })
  share.append(box, el('span', undefined, 'Let other profiles view my workouts'))
  const shareHint = el('p', 'hint', box.checked
    ? 'Other profiles can view your workouts, but not change them.'
    : 'Other profiles cannot see your workouts.')
  card.append(share, shareHint)

  // --- PIN (redrawn after each change) ---
  const pinArea = el('div')
  card.append(pinArea)

  function drawPin(): void {
    const current = getProfiles().find((p) => p.id === profile.id) ?? profile
    pinArea.replaceChildren()
    const status = el('p', 'hint')
    status.setAttribute('role', 'status')

    if (!current.pinHash) {
      pinArea.append(el('h3', undefined, 'PIN'))
      const form = el('form')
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
        drawPin()
      })
      pinArea.append(form, el('p', 'hint',
        'Asks for this PIN whenever someone opens your profile. It keeps casual snoopers out, but everyone shares one household login, so it is not strong security. Do not reuse a PIN you use elsewhere.'))
      return
    }

    pinArea.append(el('h3', undefined, 'PIN is on'))
    const form = el('form')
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
      } else if (PIN_PATTERN.test(next.value)) {
        setProfilePin(profile.id, await createPin(next.value))
      } else {
        status.textContent = PIN_RULE
        go.disabled = false
        return
      }
      drawPin()
    })
    pinArea.append(form)
  }
  drawPin()

  container.append(card)
}
