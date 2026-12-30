// The rest timer card shown on the Stop Watch screen and while logging a template.
// Idle: pick a length and press Start. Running: countdown with +/-15 s and Stop.
// Finished: "Rest over" message (the phone also beeps and vibrates).

import { el } from '../dom.ts'
import { iconHeading } from '../icons.ts'
import { adjust, formatClock, fractionLeft, getState, start, stop, subscribe, type TimerStatus } from '../rest-timer.ts'
import { getRestSeconds, setRestSeconds } from '../storage.ts'

const PRESETS = [60, 90, 120, 180] // seconds

// The ring around the clock, which empties as the rest runs out.
export function buildRing(): { svg: SVGSVGElement; left: SVGCircleElement } {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  svg.setAttribute('viewBox', '0 0 100 100')
  svg.setAttribute('aria-hidden', 'true')
  const circle = (className: string): SVGCircleElement => {
    const c = document.createElementNS('http://www.w3.org/2000/svg', 'circle')
    for (const [name, value] of Object.entries({ cx: '50', cy: '50', r: '45', pathLength: '1', class: className })) c.setAttribute(name, value)
    return c
  }
  const left = circle('ring-left')
  svg.append(circle('ring-track'), left)
  return { svg, left }
}

export function renderRestTimer(container: HTMLElement): void {
  const card = el('section', 'card timer-card')
  card.append(iconHeading('stopwatch', 'Rest timer'))

  const display = el('div', 'timer-display')
  display.setAttribute('role', 'timer')
  const message = el('p', 'timer-message')
  message.setAttribute('role', 'status') // read out when the rest ends
  const controls = el('div', 'timer-controls')
  const ring = buildRing()
  const face = el('div', 'timer-ring')
  face.append(ring.svg, display)
  const layout = el('div', 'rest-layout')
  layout.append(face, controls)
  card.append(layout, message)

  let drawn: TimerStatus | null = null

  function button(label: string, onClick: () => void, className?: string): HTMLButtonElement {
    const b = el('button', className, label)
    b.type = 'button'
    b.addEventListener('click', onClick)
    return b
  }

  // Rebuilds the buttons. Only runs when the status changes (not every tick),
  // so a button never disappears under your finger.
  function buildControls(status: TimerStatus): void {
    controls.replaceChildren()
    const chosen = getRestSeconds()

    if (status === 'idle') {
      const row = el('div', 'timer-presets')
      for (const seconds of PRESETS) {
        const preset = button(formatClock(seconds), () => {
          setRestSeconds(seconds)
          buildControls('idle')
          update()
        }, seconds === chosen ? 'preset selected' : 'preset')
        preset.setAttribute('aria-pressed', String(seconds === chosen))
        row.append(preset)
      }
      controls.append(row, button('Start rest', () => start(getRestSeconds()), 'primary'))
    } else if (status === 'running') {
      const row = el('div', 'button-row')
      row.append(button('-15 s', () => adjust(-15)), button('+15 s', () => adjust(15)))
      controls.append(row, button('Stop', stop))
    } else {
      const row = el('div', 'button-row')
      row.append(button('Dismiss', stop), button('Rest again', () => start(getRestSeconds()), 'primary'))
      controls.append(row)
    }
    drawn = status
  }

  // Refreshes the clock text (and the buttons if the status changed).
  function update(): void {
    const state = getState()
    if (state.status !== drawn) buildControls(state.status)

    if (state.status === 'idle') {
      display.textContent = formatClock(getRestSeconds())
      message.textContent = ''
    } else if (state.status === 'running') {
      display.textContent = formatClock(state.remainingSeconds)
      message.textContent = ''
    } else {
      display.textContent = '0:00'
      message.textContent = 'Rest over - time for your next set!'
    }
    // Full while waiting to start, then empties.
    ring.left.style.strokeDashoffset = String(1 - (state.status === 'idle' ? 1 : fractionLeft()))
    card.classList.toggle('running', state.status === 'running')
    card.classList.toggle('finished', state.status === 'finished')
  }

  update()
  container.append(card)

  // Keep the clock ticking while this card is on screen. When the screen is
  // redrawn (card no longer on the page), stop listening so nothing leaks.
  const unsubscribe = subscribe(refresh)
  const tick = setInterval(refresh, 250)
  function refresh(): void {
    if (!card.isConnected) {
      clearInterval(tick)
      unsubscribe()
      return
    }
    update()
  }
}
