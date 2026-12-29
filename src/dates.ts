// A date as YYYY-MM-DD in the user's own timezone.
// (toISOString() would use UTC and can give "tomorrow" or "yesterday".)
function toLocalIso(d: Date): string {
  const month = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${d.getFullYear()}-${month}-${day}`
}

export function todayLocal(): string {
  return toLocalIso(new Date())
}

// The seven days (Monday to Sunday) of the week that `from` is in, as YYYY-MM-DD.
export function weekOf(from: Date = new Date()): string[] {
  const sinceMonday = (from.getDay() + 6) % 7
  return Array.from({ length: 7 }, (_, i) => daysAgo(sinceMonday - i, from))
}

// The date `days` days before `from` (default: today), as YYYY-MM-DD.
export function daysAgo(days: number, from: Date = new Date()): string {
  return toLocalIso(new Date(from.getFullYear(), from.getMonth(), from.getDate() - days))
}
