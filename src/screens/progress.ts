// Charts showing how the current profile is improving, one exercise at a time.
//   Weights -> heaviest weight and total volume per day
//   Cardio  -> distance and pace per day

import {
  CategoryScale,
  Chart,
  Filler,
  LinearScale,
  LineController,
  LineElement,
  PointElement,
  Tooltip,
} from 'chart.js'
import { el } from '../dom.ts'
import {
  distanceByDay,
  formatPace,
  heaviestByDay,
  onlyBodyweight,
  onlyCardio,
  onlyWeights,
  paceByDay,
  repsByDay,
  round2,
  totalReps,
  volumeByDay,
  type DayPoint,
} from '../stats.ts'
import { getEntries, getExercises } from '../storage.ts'
import type { Profile } from '../types.ts'
import {
  formatDistance,
  formatPaceWithUnit,
  formatWeight,
  kgToUnit,
  kmToUnit,
  paceToUnit,
  unitsOf,
} from '../units.ts'

// Only register the chart parts we use, to keep the app small.
Chart.register(CategoryScale, LinearScale, LineController, LineElement, PointElement, Tooltip, Filler)

// Charts currently on screen. We destroy them before drawing new ones.
let charts: Chart[] = []

function shortDate(isoDate: string): string {
  const [year, month, day] = isoDate.split('-').map(Number)
  return new Date(year, month - 1, day).toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'short',
  })
}

interface ChartOptions {
  title: string
  unit: string // shown in tooltips
  points: DayPoint[]
  colour: string
  format?: (value: number) => string // how to show a value in the tooltip
}

function addChart(container: HTMLElement, options: ChartOptions): void {
  const card = el('section', 'card flush chart-card')
  card.append(el('h2', undefined, options.title))

  const box = el('div', 'chart-box')
  const canvas = el('canvas')
  canvas.setAttribute('role', 'img')
  canvas.setAttribute('aria-label', `${options.title} chart`)
  box.append(canvas)
  card.append(box)
  container.append(card)

  const format = options.format ?? ((v: number) => String(round2(v)))

  charts.push(
    new Chart(canvas, {
      type: 'line',
      data: {
        labels: options.points.map((p) => shortDate(p.date)),
        datasets: [
          {
            data: options.points.map((p) => p.value),
            borderColor: options.colour,
            backgroundColor: options.colour + '22', // same colour, very see-through
            pointBackgroundColor: options.colour,
            fill: true,
            tension: 0.25,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              label: (item) => `${format(item.parsed.y ?? 0)} ${options.unit}`,
            },
          },
        },
        scales: {
          y: { beginAtZero: false },
        },
      },
    }),
  )
}

function statTile(label: string, value: string): HTMLElement {
  const tile = el('div', 'stat')
  tile.append(el('div', 'stat-value', value), el('div', 'stat-label', label))
  return tile
}

export function renderProgress(
  container: HTMLElement,
  profile: Profile,
  selectedExerciseId?: string,
): void {
  charts.forEach((c) => c.destroy())
  charts = []
  container.replaceChildren()
  container.append(el('h1', undefined, 'Progress'))

  const allEntries = getEntries(profile.id)
  if (allEntries.length === 0) {
    container.append(el('p', 'hint', 'Log a few workouts and your progress charts will appear here.'))
    return
  }

  const exercises = getExercises()
  const logged = exercises
    .filter((e) => allEntries.some((entry) => entry.exerciseId === e.id))
    .sort((a, b) => a.name.localeCompare(b.name))
  const exercise = logged.find((e) => e.id === selectedExerciseId) ?? logged[0]

  // --- Exercise picker ---
  const picker = el('select')
  picker.setAttribute('aria-label', 'Exercise')
  for (const e of logged) {
    const option = el('option', undefined, e.name)
    option.value = e.id
    picker.append(option)
  }
  picker.value = exercise.id
  picker.addEventListener('change', () => renderProgress(container, profile, picker.value))
  container.append(picker)

  const entries = allEntries.filter((e) => e.exerciseId === exercise.id)
  const sessions = new Set(entries.map((e) => e.date)).size
  container.append(
    el('p', 'hint', `${sessions} ${sessions === 1 ? 'day' : 'days'} logged for ${exercise.name}`),
  )

  const units = unitsOf(profile)
  const stats = el('div', 'stats')
  const chartArea = el('div', 'chart-area')

  // The numbers are calculated in kg and km, then converted to the person's
  // units just before they're shown.
  const inWeight = (points: DayPoint[]): DayPoint[] =>
    points.map((p) => ({ ...p, value: kgToUnit(p.value, units.weight) }))
  const inDistance = (points: DayPoint[]): DayPoint[] =>
    points.map((p) => ({ ...p, value: kmToUnit(p.value, units.distance) }))
  const inPace = (points: DayPoint[]): DayPoint[] =>
    points.map((p) => ({ ...p, value: paceToUnit(p.value, units.distance) }))

  if (exercise.type === 'bodyweight') {
    // Body weight exercises are all about total reps: reps x sets, added up per day.
    const bodyweight = onlyBodyweight(entries)
    const daily = repsByDay(bodyweight)
    const bestDay = Math.max(...daily.map((p) => p.value))
    const allTime = bodyweight.reduce((sum, e) => sum + totalReps(e), 0)
    stats.append(statTile('Best day', `${bestDay} reps`), statTile('All-time total', `${allTime} reps`))
    addChart(chartArea, {
      title: 'Total reps per day (reps x sets)',
      unit: 'reps',
      points: daily,
      colour: profile.colour,
    })
  } else if (exercise.type === 'weights') {
    const weights = onlyWeights(entries)
    const bestWeight = Math.max(...weights.map((e) => e.weightKg))
    const bestVolume = Math.max(...volumeByDay(weights).map((p) => p.value))
    stats.append(
      statTile('Heaviest lift', formatWeight(bestWeight, units.weight)),
      statTile('Best day volume', formatWeight(bestVolume, units.weight)),
    )
    addChart(chartArea, {
      title: 'Heaviest weight per day',
      unit: units.weight,
      points: inWeight(heaviestByDay(weights)),
      colour: profile.colour,
    })
    addChart(chartArea, {
      title: 'Total volume per day (weight x reps x sets)',
      unit: units.weight,
      points: inWeight(volumeByDay(weights)),
      colour: profile.colour,
    })
    // The same chart on every Weights page: everything lifted that day, across
    // ALL weight exercises (weight x reps x sets, added up).
    addChart(chartArea, {
      title: 'Total weight lifted per day (all weight exercises)',
      unit: units.weight,
      points: inWeight(volumeByDay(onlyWeights(allEntries))),
      colour: profile.colour,
    })
  } else {
    const cardio = onlyCardio(entries)
    const longest = Math.max(...cardio.map((e) => e.distanceKm))
    const fastest = Math.min(...cardio.map((e) => e.durationMin / e.distanceKm))
    stats.append(
      statTile('Longest distance', formatDistance(longest, units.distance)),
      statTile('Fastest pace', formatPaceWithUnit(fastest, units.distance)),
    )
    addChart(chartArea, {
      title: 'Distance per day',
      unit: units.distance,
      points: inDistance(distanceByDay(cardio)),
      colour: profile.colour,
    })
    addChart(chartArea, {
      title: 'Pace per day (lower is faster)',
      unit: `min/${units.distance}`,
      points: inPace(paceByDay(cardio)),
      colour: profile.colour,
      format: formatPace,
    })
  }

  container.append(stats, chartArea)
}
