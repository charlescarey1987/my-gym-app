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

export interface MonthOfDays {
  month: string // YYYY-MM
  days: string[]
}

// Sorts dates (newest first) into this month's, earlier months of this year, and
// earlier years with their months. Last month always counts as one of the earlier
// months, so in January, December isn't tucked away under last year. Everything
// stays newest first.
export function groupDays(days: string[], today: string): { thisMonth: string[]; months: MonthOfDays[]; years: { year: string; months: MonthOfDays[] }[] } {
  const thisMonth: string[] = []
  const all: MonthOfDays[] = []
  for (const day of days) {
    const month = day.slice(0, 7)
    if (month >= today.slice(0, 7)) thisMonth.push(day)
    else if (all.at(-1)?.month === month) all.at(-1)!.days.push(day)
    else all.push({ month, days: [day] })
  }

  const yearOf = (m: MonthOfDays): string => m.month.slice(0, 4)
  const [year, month] = today.split('-').map(Number)
  const lastMonth = toLocalIso(new Date(year, month - 2, 1)).slice(0, 7)
  const isRecent = (m: MonthOfDays): boolean => yearOf(m) === today.slice(0, 4) || m.month === lastMonth
  const older = all.filter((m) => !isRecent(m))
  return {
    thisMonth,
    months: all.filter(isRecent),
    years: [...new Set(older.map(yearOf))].map((y) => ({ year: y, months: older.filter((m) => yearOf(m) === y) })),
  }
}
