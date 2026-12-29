// The Progress page: how a profile is improving, and everything they have logged.
//   All exercises -> total weight lifted per day, then every workout
//   One exercise  -> its best results, a chart, then its own workouts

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
import type { Entry, Profile } from '../types.ts'
import {
  formatDistance,
  formatPaceWithUnit,
  formatWeight,
  kgToUnit,
  kmToUnit,
  paceToUnit,
  unitsOf,
  type Units,
} from '../units.ts'
import { renderHistoryList } from './history.ts'

// Only register the chart parts we use, to keep the app small.
Chart.register(CategoryScale, LinearScale, LineController, LineElement, PointElement, Tooltip, Filler)

// The app's cyan, and text and lines that show up on a dark card (see style.css).
const CHART_COLOUR = '#22d3ee'
Chart.defaults.color = '#b7c0d6'
Chart.defaults.borderColor = '#2b3553'

const ALL = 'all'

// The chart currently on screen. We destroy it before drawing a new one.
let chart: Chart | null = null

function shortDate(isoDate: string): string {
  const [year, month, day] = isoDate.split('-').map(Number)
  return new Date(year, month - 1, day).toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'short',
  })
}

// One thing to plot, e.g. "Heaviest" for a weights exercise.
interface Metric {
  label: string // the button that chooses it
  title: string
  unit: string // shown in tooltips
  points: DayPoint[]
  format?: (value: number) => string // how to show a value in the tooltip
}

function drawChart(box: HTMLElement, metric: Metric, colour: string): void {
  const canvas = el('canvas')
  canvas.setAttribute('role', 'img')
  canvas.setAttribute('aria-label', `${metric.title} chart`)
  box.replaceChildren(canvas)

  const format = metric.format ?? ((v: number) => String(round2(v)))

  chart = new Chart(canvas, {
    type: 'line',
    data: {
      labels: metric.points.map((p) => shortDate(p.date)),
      datasets: [
        {
          data: metric.points.map((p) => p.value),
          borderColor: colour,
          backgroundColor: colour + '22', // same colour, very see-through
          pointBackgroundColor: colour,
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
            label: (item) => `${format(item.parsed.y ?? 0)} ${metric.unit}`,
          },
        },
      },
      scales: {
        y: { beginAtZero: false },
      },
    },
  })
}

// A card with one chart. With several metrics, buttons choose which one to show.
function renderChartCard(container: HTMLElement, metrics: Metric[], colour: string): void {
  const card = el('section', 'card flush chart-card')
  const title = el('h2')
  const box = el('div', 'chart-box')
  const toggle = el('div', 'toggle')
  const buttons = metrics.map((metric) => {
    const button = el('button', 'toggle-option', metric.label)
    button.type = 'button'
    button.addEventListener('click', () => show(metric))
    return button
  })
  toggle.append(...buttons)

  function show(metric: Metric): void {
    chart?.destroy()
    title.textContent = metric.title
    buttons.forEach((button, i) => {
      button.classList.toggle('selected', metrics[i] === metric)
      button.setAttribute('aria-pressed', String(metrics[i] === metric))
    })
    drawChart(box, metric, colour)
  }

  if (metrics.length > 1) card.append(toggle)
  card.append(title, box)
  container.append(card)
  show(metrics[0])
}

function statTile(label: string, value: string): HTMLElement {
  const tile = el('div', 'stat')
  tile.append(el('div', 'stat-value', value), el('div', 'stat-label', label))
  return tile
}

// The best results and what to plot for one exercise. The numbers are calculated
// in kg and km, then converted to the person's units just before they're shown.
function describeExercise(entries: Entry[], units: Units): { stats: [string, string][]; metrics: Metric[] } {
  const convert = (points: DayPoint[], change: (value: number) => number): DayPoint[] =>
    points.map((p) => ({ ...p, value: change(p.value) }))

  const weights = onlyWeights(entries)
  if (weights.length > 0) {
    const volume = volumeByDay(weights)
    const inWeight = (points: DayPoint[]): DayPoint[] => convert(points, (v) => kgToUnit(v, units.weight))
    return {
      stats: [
        ['Heaviest lift', formatWeight(Math.max(...weights.map((e) => e.weightKg)), units.weight)],
        ['Best day volume', formatWeight(Math.max(...volume.map((p) => p.value)), units.weight)],
      ],
      metrics: [
        { label: 'Heaviest', title: 'Heaviest weight per day', unit: units.weight, points: inWeight(heaviestByDay(weights)) },
        { label: 'Volume', title: 'Total volume per day (weight x reps)', unit: units.weight, points: inWeight(volume) },
      ],
    }
  }

  const bodyweight = onlyBodyweight(entries)
  if (bodyweight.length > 0) {
    // Body weight exercises are all about total reps: the reps of every set, added up per day.
    const daily = repsByDay(bodyweight)
    return {
      stats: [
        ['Best day', `${Math.max(...daily.map((p) => p.value))} reps`],
        ['All-time total', `${bodyweight.reduce((sum, e) => sum + totalReps(e), 0)} reps`],
      ],
      metrics: [{ label: 'Reps', title: 'Total reps per day', unit: 'reps', points: daily }],
    }
  }

  const cardio = onlyCardio(entries)
  return {
    stats: [
      ['Longest distance', formatDistance(Math.max(...cardio.map((e) => e.distanceKm)), units.distance)],
      ['Fastest pace', formatPaceWithUnit(Math.min(...cardio.map((e) => e.durationMin / e.distanceKm)), units.distance)],
    ],
    metrics: [
      { label: 'Distance', title: 'Distance per day', unit: units.distance, points: convert(distanceByDay(cardio), (v) => kmToUnit(v, units.distance)) },
      { label: 'Pace', title: 'Pace per day (lower is faster)', unit: `min/${units.distance}`, points: convert(paceByDay(cardio), (v) => paceToUnit(v, units.distance)), format: formatPace },
    ],
  }
}

export function renderProgress(
  container: HTMLElement,
  profile: Profile,
  { selectedId = ALL }: { selectedId?: string } = {},
): void {
  chart?.destroy()
  chart = null
  container.replaceChildren()
  container.append(el('h1', undefined, 'Progress'))

  const allEntries = getEntries(profile.id) // newest first
  if (allEntries.length === 0) {
    container.append(el('p', 'hint', 'Nothing logged yet. Head to the Exercises tab and tap an exercise to add your first workout.'))
    return
  }

  const exercises = getExercises()
  const nameOf = (id: string): string => exercises.find((e) => e.id === id)?.name ?? 'Unknown exercise'
  // Only exercises with something logged. If the chosen one no longer has any, show all.
  const loggedIds = [...new Set(allEntries.map((e) => e.exerciseId))].sort((a, b) => nameOf(a).localeCompare(nameOf(b)))
  const chosenId = loggedIds.includes(selectedId) ? selectedId : ALL
  const show = (id: string): void => renderProgress(container, profile, { selectedId: id })

  // --- Exercise picker ---
  const picker = el('select')
  picker.setAttribute('aria-label', 'Exercise')
  for (const id of [ALL, ...loggedIds]) {
    const option = el('option', undefined, id === ALL ? 'All exercises' : nameOf(id))
    option.value = id
    picker.append(option)
  }
  picker.value = chosenId
  picker.addEventListener('change', () => show(picker.value))
  container.append(picker)

  // --- Best results and chart ---
  const units = unitsOf(profile)
  const entries = chosenId === ALL ? allEntries : allEntries.filter((e) => e.exerciseId === chosenId)
  if (chosenId === ALL) {
    container.append(el('p', 'hint', 'Choose an exercise, or tap its name below, to see how you are improving.'))
    // Everything lifted each day, across all weight exercises.
    const points = volumeByDay(onlyWeights(allEntries)).map((p) => ({ ...p, value: kgToUnit(p.value, units.weight) }))
    if (points.length > 1) {
      renderChartCard(container, [{ label: 'Weight', title: 'Total weight lifted per day', unit: units.weight, points }], CHART_COLOUR)
    }
  } else {
    const { stats, metrics } = describeExercise(entries, units)
    const tiles = el('div', 'stats progress-stats')
    tiles.append(...stats.map(([label, value]) => statTile(label, value)))
    container.append(tiles)
    // One day is only a dot, so wait until there is something to compare.
    if (metrics[0].points.length > 1) renderChartCard(container, metrics, CHART_COLOUR)
    else container.append(el('p', 'hint', 'Your chart will appear once this is logged on two different days.'))
  }

  // --- The workouts themselves ---
  container.append(el('h2', 'section-title', 'Workouts'))
  renderHistoryList(container, profile, entries, {
    nameOf,
    onPick:
      chosenId === ALL
        ? (id) => {
            show(id)
            window.scrollTo(0, 0)
          }
        : undefined,
    onChange: () => show(chosenId),
  })
}
