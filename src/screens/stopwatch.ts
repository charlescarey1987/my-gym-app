// The Challenge screen: a stopwatch that counts up, the rest timer, and the
// physical challenges.

import { el } from '../dom.ts'
import { iconButton, iconHeading, renderIcon } from '../icons.ts'
import { elapsedMs, formatElapsed, isRunning, reset, start, stop } from '../stopwatch.ts'
import type { Profile } from '../types.ts'
import { renderFitnessTests } from './fitness-tests.ts'
import { buildRing, renderRestTimer } from './rest-timer.ts'

export function renderStopwatchScreen(container: HTMLElement, profile: Profile, arrived: boolean): void {
  container.classList.add('stopwatch-page')
  container.append(el('h1', undefined, 'Challenge'))
  renderStopwatch(container)
  renderRestTimer(container)
  renderFitnessTests(container, profile, arrived)
}

function renderStopwatch(container: HTMLElement): void {
  const card = el('section', 'card timer-card')
  const display = el('div', 'timer-display')
  display.setAttribute('role', 'timer')

  // The ring fills once a minute.
  const ring = buildRing()
  const face = el('div', 'stopwatch-face')
  face.append(ring.svg, display)

  const toggle = el('button', 'primary with-icon')
  toggle.type = 'button'
  toggle.addEventListener('click', () => {
    if (isRunning()) stop()
    else start()
    update()
  })
  const clear = iconButton('', 'reset', 'Reset')
  clear.type = 'button'
  clear.addEventListener('click', () => {
    reset()
    update()
  })

  function update(): void {
    const elapsed = elapsedMs()
    display.textContent = formatElapsed(elapsed)
    const label = isRunning() ? 'Stop' : elapsed > 0 ? 'Resume' : 'Start'
    if (toggle.textContent !== label) toggle.replaceChildren(renderIcon(isRunning() ? 'pause' : 'play', 'icon'), el('span', undefined, label))
    display.classList.toggle('long', elapsed >= 3_600_000)
    ring.left.style.strokeDashoffset = String(1 - (elapsed % 60_000) / 60_000)
    ring.left.classList.toggle('empty', elapsed === 0)
    card.classList.toggle('running', isRunning())
    clear.disabled = !isRunning() && elapsed === 0
  }

  const row = el('div', 'button-row')
  row.append(clear, toggle)
  card.append(iconHeading('stopwatch', 'Stopwatch'), face, row)
  update()
  container.append(card)

  // Keep the display moving until the screen is redrawn (card no longer on the page).
  const tick = setInterval(() => {
    if (!card.isConnected) clearInterval(tick)
    else if (isRunning()) update()
  }, 100)
}
