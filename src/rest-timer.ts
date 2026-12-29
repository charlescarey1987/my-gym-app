// The rest timer's brain. It has no screen code, so it keeps running (and still
// beeps) if you switch tabs. It works from the clock ("ends at 10:42:30") rather
// than counting ticks, so it stays accurate even if the phone slows the page down.

export type TimerStatus = 'idle' | 'running' | 'finished'

export interface TimerState {
  status: TimerStatus
  remainingSeconds: number // 0 unless running
}

let status: TimerStatus = 'idle'
let totalMs = 0 // the whole length of this rest
let endsAt = 0 // timestamp (ms) when the rest is over
let finishTimeout: ReturnType<typeof setTimeout> | undefined
let audio: AudioContext | undefined
const listeners = new Set<() => void>()

function notify(): void {
  listeners.forEach((listener) => listener())
}

// Call `listener` whenever the status changes. Returns a function that stops listening.
export function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

// Browsers only allow sound after a tap, so we prepare it when the timer starts.
function prepareSound(): void {
  try {
    if (typeof AudioContext === 'undefined') return
    audio ??= new AudioContext()
    void audio.resume()
  } catch {
    // No sound available: the vibration and the on-screen message still work.
  }
}

function beep(): void {
  if (!audio) return
  try {
    for (let i = 0; i < 3; i++) {
      const start = audio.currentTime + i * 0.35
      const oscillator = audio.createOscillator()
      const gain = audio.createGain()
      oscillator.frequency.value = 880
      gain.gain.value = 0.2
      oscillator.connect(gain)
      gain.connect(audio.destination)
      oscillator.start(start)
      oscillator.stop(start + 0.2)
    }
  } catch {
    // ignore: not being able to beep must never break the app
  }
}

function alertUser(): void {
  try {
    if (typeof navigator !== 'undefined') navigator.vibrate?.([300, 150, 300, 150, 300])
  } catch {
    // ignore
  }
  beep()
}

function finish(): void {
  clearTimeout(finishTimeout)
  if (status !== 'running') return
  status = 'finished'
  alertUser()
  notify()
}

function schedule(): void {
  clearTimeout(finishTimeout)
  finishTimeout = setTimeout(() => {
    // Browsers can wake a timer slightly early; if so, wait for the rest.
    if (Date.now() < endsAt) schedule()
    else finish()
  }, Math.max(0, endsAt - Date.now()))
}

export function start(seconds: number): void {
  prepareSound()
  status = 'running'
  totalMs = seconds * 1000
  endsAt = Date.now() + totalMs
  schedule()
  notify()
}

// Add (or take away) time while running. Taking away more than is left ends the rest.
export function adjust(deltaSeconds: number): void {
  if (status !== 'running') return
  endsAt += deltaSeconds * 1000
  totalMs = Math.max(totalMs, endsAt - Date.now())
  if (endsAt <= Date.now()) finish()
  else schedule()
  notify()
}

// Cancel the rest, or dismiss the "rest over" message.
export function stop(): void {
  clearTimeout(finishTimeout)
  status = 'idle'
  notify()
}

export function getState(): TimerState {
  // If the page was frozen in the background, catch up now.
  if (status === 'running' && Date.now() >= endsAt) finish()
  return {
    status,
    remainingSeconds: status === 'running' ? Math.ceil((endsAt - Date.now()) / 1000) : 0,
  }
}

// How much of the rest is left, from 1 (just started) to 0 (over).
export function fractionLeft(): number {
  return status === 'running' ? Math.max(0, (endsAt - Date.now()) / totalMs) : 0
}

// 90 -> "1:30"
export function formatClock(totalSeconds: number): string {
  const seconds = Math.max(0, Math.round(totalSeconds))
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
}
