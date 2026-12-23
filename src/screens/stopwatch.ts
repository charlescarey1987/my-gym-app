// The Stop Watch screen: a stopwatch that counts up, and the rest timer.

import { el } from '../dom.ts'
import { elapsedMs, formatElapsed, isRunning, reset, start, stop } from '../stopwatch.ts'
import { renderRestTimer } from './rest-timer.ts'

export function renderStopwatchScreen(container: HTMLElement): void {
  container.append(el('h1', undefined, 'Stop Watch'))
  renderStopwatch(container)
  renderRestTimer(container)
}

function renderStopwatch(container: HTMLElement): void {
  const card = el('section', 'card timer-card')
  const display = el('div', 'timer-display')
  display.setAttribute('role', 'timer')

  const toggle = el('button', 'primary')
  toggle.type = 'button'
  toggle.addEventListener('click', () => {
    if (isRunning()) stop()
    else start()
    update()
  })
  const clear = el('button', undefined, 'Reset')
  clear.type = 'button'
  clear.addEventListener('click', () => {
    reset()
    update()
  })

  function update(): void {
    const elapsed = elapsedMs()
    display.textContent = formatElapsed(elapsed)
    const label = isRunning() ? 'Stop' : elapsed > 0 ? 'Resume' : 'Start'
    if (toggle.textContent !== label) toggle.textContent = label
    clear.disabled = !isRunning() && elapsed === 0
  }

  const row = el('div', 'button-row')
  row.append(clear, toggle)
  card.append(el('h2', undefined, 'Stopwatch'), display, row)
  update()
  container.append(card)

  // Keep the display moving until the screen is redrawn (card no longer on the page).
  const tick = setInterval(() => {
    if (!card.isConnected) clearInterval(tick)
    else if (isRunning()) update()
  }, 100)
}
