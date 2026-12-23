// The stopwatch's brain. Like the rest timer, it has no screen code and works
// from the clock, so it keeps counting accurately if you switch tabs or the
// phone slows the page down.

let startedAt: number | null = null // timestamp (ms) of the last Start, or null when stopped
let savedMs = 0 // time counted before the last Start

export function isRunning(): boolean {
  return startedAt !== null
}

export function elapsedMs(): number {
  return savedMs + (startedAt === null ? 0 : Math.max(0, Date.now() - startedAt))
}

// Start, or carry on after a stop.
export function start(): void {
  startedAt ??= Date.now()
}

export function stop(): void {
  savedMs = elapsedMs()
  startedAt = null
}

// Back to zero, and stopped.
export function reset(): void {
  savedMs = 0
  startedAt = null
}

// 83400 -> "1:23.4", and "1:02:03.4" once past an hour.
export function formatElapsed(ms: number): string {
  const tenths = Math.floor(ms / 100)
  const totalSeconds = Math.floor(tenths / 10)
  const hours = Math.floor(totalSeconds / 3600)
  const minutes = Math.floor(totalSeconds / 60) % 60
  const seconds = String(totalSeconds % 60).padStart(2, '0')
  const start = hours > 0 ? `${hours}:${String(minutes).padStart(2, '0')}` : String(minutes)
  return `${start}:${seconds}.${tenths % 10}`
}
