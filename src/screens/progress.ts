// The Progress page: how a profile is improving, and everything they have logged.
//   #progress       -> totals, a row for each exercise, then every workout
//   #progress/<id>  -> one exercise: its best results, a chart, then its workouts

import {
  Chart,
  LinearScale,
  LineController,
  LineElement,
  PointElement,
  Tooltip,
} from 'chart.js'
import { countUp, reducedMotion } from '../animate.ts'
import { el } from '../dom.ts'
import { formatDate } from '../format.ts'
import { iconButton, iconHeading, renderIcon, renderTypeBadge, type IconName } from '../icons.ts'
import { navigate } from '../router.ts'
import {
  bestEntryIds,
  daysTrained,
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
import { EXERCISE_TYPES, type Entry, type ExerciseType, type Profile } from '../types.ts'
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
Chart.register(LinearScale, LineController, LineElement, PointElement, Tooltip)

// Each kind of exercise keeps its own colour, as on its icon, and your best is gold
// (and a diamond, so it doesn't rely on colour). These match style.css.
const TYPE_COLOURS: Record<ExerciseType, string> = { cardio: '#b79cff', weights: '#22d3ee', bodyweight: '#4ade80' }
const BEST_COLOUR = '#fbc02d'
const CARD_COLOUR = '#1a2138'
Chart.defaults.color = '#b7c0d6'
Chart.defaults.borderColor = '#2b3553'

// The chart currently on screen. We destroy it before drawing a new one.
let chart: Chart | null = null

function shortDate(isoDate: string): string {
  const [year, month, day] = isoDate.split('-').map(Number)
  return new Date(year, month - 1, day).toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'short',
    ...(year === new Date().getFullYear() ? {} : { year: '2-digit' }), // e.g. 31 Oct 25
  })
}

// A date as a number of days, so points can be placed on a scale, and back again.
function dayNumber(isoDate: string): number {
  return Math.round(Date.parse(isoDate) / 86_400_000)
}
function isoOf(day: number): string {
  return new Date(day * 86_400_000).toISOString().slice(0, 10)
}

// One thing to plot, e.g. "Heaviest" for a weights exercise.
interface Metric {
  label: string // the button that chooses it
  title: string
  unit: string // shown in tooltips
  points: DayPoint[]
  format?: (value: number) => string // how to write a value, if not as a plain number
  lowerIsBetter?: boolean // pace
}

// A value of this metric in words, e.g. "82.5 kg".
function show(metric: Metric, value: number): string {
  return `${metric.format ? metric.format(value) : round2(value).toLocaleString()} ${metric.unit}`
}

// The best day; the first one, if several are equal.
function bestPoint({ points, lowerIsBetter }: Metric): DayPoint {
  return points.reduce((best, p) => ((lowerIsBetter ? p.value < best.value : p.value > best.value) ? p : best))
}

function drawChart(box: HTMLElement, metric: Metric, colour: string): void {
  const canvas = el('canvas')
  canvas.setAttribute('role', 'img')
  canvas.setAttribute('aria-label', `${metric.title} chart. The numbers are in the workouts below.`)
  box.replaceChildren(canvas)

  const { points } = metric
  const best = points.indexOf(bestPoint(metric))
  const only = <T,>(special: T, usual: T): T[] => points.map((_, i) => (i === best ? special : usual))

  chart = new Chart(canvas, {
    type: 'line',
    data: {
      datasets: [
        {
          // Placed by date, so a long gap between workouts looks like one.
          data: points.map((p) => ({ x: dayNumber(p.date), y: p.value })),
          clip: 14, // the first and last points may stick out over the edge
          borderColor: colour,
          borderWidth: 2,
          pointBackgroundColor: only(BEST_COLOUR, colour),
          pointBorderColor: CARD_COLOUR, // a gap between the line and each point
          pointBorderWidth: 2,
          pointStyle: only('rectRot', 'circle'),
          pointRadius: only(9, points.length > 30 ? 0 : 5),
          pointHoverRadius: only(11, 7),
          cubicInterpolationMode: 'monotone', // smooth, but never past the real numbers
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: reducedMotion() ? false : { duration: 700 },
      interaction: { mode: 'nearest', axis: 'x', intersect: false }, // no need to hit a point exactly
      plugins: {
        legend: { display: false },
        tooltip: {
          displayColors: false,
          callbacks: {
            title: (items) => (items.length > 0 ? formatDate(points[items[0].dataIndex].date) : ''),
            label: (item) => `${show(metric, item.parsed.y ?? 0)}${item.dataIndex === best ? ' - your best' : ''}`,
          },
        },
      },
      scales: {
        x: {
          type: 'linear',
          min: dayNumber(points[0].date),
          max: dayNumber(points[points.length - 1].date),
          grid: { display: false },
          ticks: { precision: 0, maxTicksLimit: 5, maxRotation: 0, includeBounds: true, callback: (value) => shortDate(isoOf(Number(value))) },
        },
        y: { beginAtZero: false, grace: '8%', ticks: { maxTicksLimit: 5, callback: (value) => (metric.format ? metric.format(Number(value)) : Number(value).toLocaleString()) } },
      },
      layout: { padding: { top: 8, right: 12 } }, // room for a best at the very edge
    },
  })
}

// How far you have come since the first time, e.g. "Up 5 kg since 3 Nov".
function describeTrend(metric: Metric): { text: string; better: boolean } {
  const { points } = metric
  const change = points[points.length - 1].value - points[0].value
  const since = `since ${shortDate(points[0].date)}`
  if (show(metric, Math.abs(change)) === show(metric, 0)) return { text: `Level with your first time (${shortDate(points[0].date)})`, better: false }
  const words = metric.lowerIsBetter ? ['Slower by', 'Faster by'] : ['Up', 'Down']
  return { text: `${words[change > 0 ? 0 : 1]} ${show(metric, Math.abs(change))} ${since}`, better: change > 0 !== Boolean(metric.lowerIsBetter) }
}

// A card with one chart. With several metrics, buttons choose which one to show.
function renderChartCard(container: HTMLElement, metrics: Metric[], colour: string, withTrend: boolean): void {
  const card = el('section', 'card flush chart-card')
  const title = el('h2')
  const trend = el('p', 'trend')
  const box = el('div', 'chart-box')
  const key = el('p', 'chart-key')
  const toggle = el('div', 'toggle')
  const buttons = metrics.map((metric) => {
    const button = el('button', 'toggle-option', metric.label)
    button.type = 'button'
    button.addEventListener('click', () => showMetric(metric))
    return button
  })
  toggle.append(...buttons)

  function showMetric(metric: Metric): void {
    chart?.destroy()
    title.textContent = metric.title
    buttons.forEach((button, i) => {
      button.classList.toggle('selected', metrics[i] === metric)
      button.setAttribute('aria-pressed', String(metrics[i] === metric))
    })
    const { text, better } = describeTrend(metric)
    trend.replaceChildren(...(better ? [renderIcon('chart', 'icon')] : []), el('span', undefined, text))
    trend.classList.toggle('better', better)
    const best = bestPoint(metric)
    key.replaceChildren(el('span', 'best-mark'), el('span', undefined, `Best: ${show(metric, best.value)} on ${formatDate(best.date)}`))
    drawChart(box, metric, colour)
  }

  if (metrics.length > 1) card.append(toggle)
  card.append(title)
  if (withTrend) card.append(trend)
  card.append(box, key)
  container.append(card)
  showMetric(metrics[0])
}

// A tiny line showing the shape of an exercise's progress. Decoration: the row
// it sits in says the best result in words.
function renderSparkline(points: DayPoint[]): SVGSVGElement {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  svg.setAttribute('viewBox', '0 0 64 28')
  svg.setAttribute('class', 'sparkline')
  svg.setAttribute('aria-hidden', 'true')
  const values = points.map((p) => p.value)
  const low = Math.min(...values)
  const range = Math.max(...values) - low
  const first = dayNumber(points[0].date)
  const span = dayNumber(points[points.length - 1].date) - first
  const at = points.map((p) => [4 + ((dayNumber(p.date) - first) / span) * 56, range === 0 ? 14 : 24 - ((p.value - low) / range) * 20])
  const line = document.createElementNS('http://www.w3.org/2000/svg', 'polyline')
  line.setAttribute('points', at.map((xy) => xy.map(round2).join(',')).join(' '))
  const dot = document.createElementNS('http://www.w3.org/2000/svg', 'circle')
  const [x, y] = at[at.length - 1]
  for (const [name, value] of Object.entries({ cx: x, cy: y, r: 3.5 })) dot.setAttribute(name, String(round2(value)))
  svg.append(line, dot)
  return svg
}

function statTile(icon: IconName, label: string, value: string, counts = false): HTMLElement {
  const tile = el('div', 'stat')
  tile.append(renderIcon(icon, `icon ${icon}`), el('div', counts ? 'stat-value count-up' : 'stat-value', value), el('div', 'stat-label', label))
  return tile
}

// The best results and what to plot for one exercise. The numbers are calculated
// in kg and km, then converted to the person's units just before they're shown.
function describeExercise(entries: Entry[], units: Units): { stats: [label: string, value: string, icon: IconName][]; metrics: Metric[] } {
  const convert = (points: DayPoint[], change: (value: number) => number): DayPoint[] =>
    points.map((p) => ({ ...p, value: change(p.value) }))

  const weights = onlyWeights(entries)
  if (weights.length > 0) {
    const volume = volumeByDay(weights)
    const inWeight = (points: DayPoint[]): DayPoint[] => convert(points, (v) => kgToUnit(v, units.weight))
    return {
      stats: [
        ['Heaviest lift', formatWeight(Math.max(...weights.map((e) => e.weightKg)), units.weight), 'trophy'],
        ['Best day volume', formatWeight(Math.max(...volume.map((p) => p.value)), units.weight), 'dumbbell'],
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
        ['Best day', `${Math.max(...daily.map((p) => p.value))} reps`, 'trophy'],
        ['All-time total', `${bodyweight.reduce((sum, e) => sum + totalReps(e), 0)} reps`, 'body'],
      ],
      metrics: [{ label: 'Reps', title: 'Total reps per day', unit: 'reps', points: daily }],
    }
  }

  const cardio = onlyCardio(entries)
  return {
    stats: [
      ['Longest distance', formatDistance(Math.max(...cardio.map((e) => e.distanceKm)), units.distance), 'trophy'],
      ['Fastest pace', formatPaceWithUnit(Math.min(...cardio.map((e) => e.durationMin / e.distanceKm)), units.distance), 'bolt'],
    ],
    metrics: [
      { label: 'Distance', title: 'Distance per day', unit: units.distance, points: convert(distanceByDay(cardio), (v) => kmToUnit(v, units.distance)) },
      { label: 'Pace', title: 'Pace per day (lower is faster)', unit: `min/${units.distance}`, points: convert(paceByDay(cardio), (v) => paceToUnit(v, units.distance)), format: formatPace, lowerIsBetter: true },
    ],
  }
}

// The dates, months and years that have been tapped open. Remembered so a redraw
// (e.g. after a sync or an edit) doesn't fold them up again.
const openWorkouts = new Set<string>()

// `exerciseId` is the exercise to show, or null for everything. `arrived` is true
// when you have just opened the page, rather than it being redrawn.
export function renderProgress(container: HTMLElement, profile: Profile, exerciseId: string | null, arrived: boolean): void {
  if (arrived) openWorkouts.clear()
  chart?.destroy()
  chart = null
  container.replaceChildren()
  container.classList.add('progress-page')
  const redraw = (): void => {
    container.classList.remove('entering') // don't play the entrance again
    renderProgress(container, profile, exerciseId, false)
  }

  const allEntries = getEntries(profile.id) // newest first
  if (allEntries.length === 0) {
    const welcome = el('section', 'card flush welcome')
    const icon = el('div', 'welcome-icon')
    icon.append(renderIcon('chart', 'icon'))
    const go = iconButton('primary go', 'dumbbell', 'Choose an exercise')
    go.addEventListener('click', () => navigate('exercises'))
    welcome.append(icon, el('h2', undefined, 'Nothing logged yet'), el('p', 'hint', 'Log your first workout and your progress will show up here.'), go)
    container.append(el('h1', undefined, 'Progress'), welcome)
    return
  }

  const exercises = getExercises()
  const nameOf = (id: string): string => exercises.find((e) => e.id === id)?.name ?? 'Unknown exercise'
  const units = unitsOf(profile)
  // If the chosen exercise has nothing logged (any more), everything is shown.
  const own = allEntries.filter((e) => e.exerciseId === exerciseId)
  const entries = own.length > 0 ? own : allEntries

  if (own.length > 0) drawExercise(container, nameOf(own[0].exerciseId), own, units)
  else drawEverything(container, allEntries, nameOf, units)

  // --- The workouts themselves ---
  const heading = iconHeading('calendar', 'Workouts')
  heading.classList.add('section-title')
  container.append(heading, el('p', 'hint days-hint', 'Tap to open a date and see what you did.'))
  renderHistoryList(container, profile, entries, {
    nameOf,
    bests: bestEntryIds(entries),
    open: openWorkouts,
    onPick: own.length > 0 ? undefined : (id) => navigate('progress', id),
    onChange: redraw,
  })

  if (arrived) {
    if (exerciseId) window.scrollTo(0, 0) // the list you came from may have been scrolled down
    countUp(container)
  }
}

// The kind of exercise chosen under "Your exercises", if any. Remembered so it is
// still open when you come back from looking at one of them.
let chosenType: ExerciseType | null = null

// "Your exercises": choose Cardio, Weights or Body Weight, and the ones you have
// logged slide open underneath. Choosing the same one again closes it.
function renderExercisePicker(entries: Entry[], nameOf: (id: string) => string, units: Units): HTMLElement {
  const byExercise = new Map<string, Entry[]>() // the latest one you did comes first
  for (const entry of entries) byExercise.set(entry.exerciseId, [...(byExercise.get(entry.exerciseId) ?? []), entry])
  const ofType = (type: ExerciseType): [string, Entry[]][] => [...byExercise].filter(([, own]) => own[0].type === type)

  const card = el('section', 'card flush exercise-picker')
  const hint = el('p', 'hint')
  const choices = el('div', 'type-choices')
  const area = el('div', 'picked-exercises')
  const buttons = EXERCISE_TYPES.map(({ type, title }) => {
    const count = ofType(type).length
    const button = el('button', `type-choice ${type}`)
    button.type = 'button'
    button.append(
      renderTypeBadge(type),
      el('span', undefined, title),
      el('span', 'choice-count', count === 0 ? 'None yet' : count === 1 ? '1 exercise' : `${count} exercises`),
    )
    button.addEventListener('click', () => choose(chosenType === type ? null : type))
    choices.append(button)
    return button
  })

  function renderRow([id, own]: [string, Entry[]], position: number): HTMLLIElement {
    const { stats, metrics } = describeExercise(own, units)
    const row = el('li', 'exercise-row')
    row.style.setProperty('--i', String(Math.min(position, 8))) // they arrive one after another
    const pick = el('button', `exercise-pick ${own[0].type}`)
    pick.type = 'button'
    const text = el('span', 'exercise-text')
    text.append(el('span', 'exercise-title', nameOf(id)), el('span', 'exercise-last', `${stats[0][0]}: ${stats[0][1]}`))
    pick.append(renderTypeBadge(own[0].type), text)
    if (metrics[0].points.length > 1) pick.append(renderSparkline(metrics[0].points))
    pick.addEventListener('click', () => navigate('progress', id))
    row.append(pick)
    return row
  }

  function draw(): void {
    EXERCISE_TYPES.forEach(({ type }, i) => buttons[i].setAttribute('aria-pressed', String(type === chosenType)))
    const found = chosenType ? ofType(chosenType) : []
    hint.textContent = found.length > 0 ? 'Tap an exercise to see how you are improving.' : 'Choose what you want to look at.'
    if (!chosenType) area.replaceChildren()
    else if (found.length === 0) area.replaceChildren(el('p', 'hint none-logged', 'Nothing logged here yet.'))
    else {
      const list = el('ul', 'exercise-rows')
      list.append(...found.map(renderRow))
      area.replaceChildren(list)
    }
  }

  function choose(type: ExerciseType | null): void {
    const before = area.offsetHeight
    chosenType = type
    area.classList.add('revealing') // the rows slide in, but not when the page is only redrawn
    draw()
    if (reducedMotion()) return
    area.animate(
      [{ height: `${before}px`, overflow: 'hidden' }, { height: `${area.offsetHeight}px`, overflow: 'hidden' }],
      { duration: 320, easing: 'cubic-bezier(0.2, 0.7, 0.3, 1)' },
    )
  }

  draw()
  card.append(iconHeading('trophy', 'Your exercises'), hint, choices, area)
  return card
}

// Everything: totals, your exercises, and the weight lifted per day.
function drawEverything(container: HTMLElement, entries: Entry[], nameOf: (id: string) => string, units: Units): void {
  container.append(el('h1', undefined, 'Progress'))

  const lifted = volumeByDay(onlyWeights(entries)).map((p) => ({ ...p, value: kgToUnit(p.value, units.weight) }))
  const days = daysTrained(entries)
  const tiles = el('div', 'stats')
  tiles.append(statTile('calendar', days === 1 ? 'day trained' : 'days trained', days.toLocaleString(), true))
  const total = Math.round(lifted.reduce((sum, p) => sum + p.value, 0))
  if (total > 0) tiles.append(statTile('dumbbell', `${units.weight} lifted in total`, total.toLocaleString(), true))
  container.append(tiles)

  container.append(renderExercisePicker(entries, nameOf, units))

  if (lifted.length > 1) {
    renderChartCard(container, [{ label: 'Weight', title: 'Weight lifted per day', unit: units.weight, points: lifted }], TYPE_COLOURS.weights, false)
  }
}

// One exercise: its best results and its chart.
function drawExercise(container: HTMLElement, name: string, entries: Entry[], units: Units): void {
  const { type } = entries[0]
  const back = el('button', 'back', '← All exercises')
  back.addEventListener('click', () => navigate('progress'))
  const title = el('div', 'progress-title')
  title.append(renderTypeBadge(type), el('h1', undefined, name))
  container.append(back, title)

  const { stats, metrics } = describeExercise(entries, units)
  const tiles = el('div', 'stats')
  tiles.append(...stats.map(([label, value, icon]) => statTile(icon, label, value)))
  container.append(tiles)

  // One day is only a dot, so wait until there is something to compare.
  if (metrics[0].points.length > 1) renderChartCard(container, metrics, TYPE_COLOURS[type], true)
  else {
    const card = el('section', 'card flush nothing-found')
    card.append(renderIcon('chart', 'icon soon'), el('p', 'hint', 'Your chart will appear once this is logged on two different days.'))
    container.append(card)
  }
}
