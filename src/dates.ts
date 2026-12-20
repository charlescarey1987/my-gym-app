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

// The date `days` days before `from` (default: today), as YYYY-MM-DD.
export function daysAgo(days: number, from: Date = new Date()): string {
  return toLocalIso(new Date(from.getFullYear(), from.getMonth(), from.getDate() - days))
}
