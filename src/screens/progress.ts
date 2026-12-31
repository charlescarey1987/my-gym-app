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
import { FITNESS_TESTS, formatTest, lowerIsBetter, testsByDay, type FitnessTest, type TestKind } from '../fitness-tests.ts'
import { formatDate } from '../format.ts'
import { iconButton, iconHeading, renderIcon, renderTestBadge, renderTypeBadge, type IconName } from '../icons.ts'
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
import { getEntries, getExercises, getTestResults } from '../storage.ts'
import { EXERCISE_TYPES, type Entry, type ExerciseType, type Profile, type TestResult } from '../types.ts'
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
const TEST_COLOURS: Record<TestKind, string> = { reps: '#4ade80', time: '#b79cff', longtime: '#b79cff', hold: '#4ade80', grip: '#22d3ee', jump: '#ff9f43' }
const BEST_COLOUR = '#fbc02d'
const CARD_COLOUR = '#1a2138'
Chart.defaults.color = '#b7c0d6'
Chart.defaults.borderColor = '#2b3553'

// The charts currently on screen, by the box each is in. One is destroyed before its
// box is used again, or when it leaves the page.
const charts = new Map<HTMLElement, Chart>()

function clearCharts(within?: HTMLElement): void {
  for (const [box, chart] of charts) {
    if (within && !within.contains(box)) continue
    chart.destroy()
    charts.delete(box)
  }
}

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
  tick?: (value: number) => string // a shorter way to write it beside the chart
  whole?: boolean // only whole numbers beside the chart
  lowerIsBetter?: boolean // pace, or the time of a run
}

// A value of this metric in words, e.g. "82.5 kg".
function show(metric: Metric, value: number): string {
  return `${metric.format ? metric.format(value) : round2(value).toLocaleString()} ${metric.unit}`.trim()
}

// The best day; the first one, if several are equal.
function bestPoint({ points, lowerIsBetter }: Metric): DayPoint {
  return points.reduce((best, p) => ((lowerIsBetter ? p.value < best.value : p.value > best.value) ? p : best))
}

// `where` says where the same numbers can be read, for people who can't see the chart.
function drawChart(box: HTMLElement, metric: Metric, colour: string, where = 'in the workouts below'): void {
  clearCharts(box)
  const canvas = el('canvas')
  canvas.setAttribute('role', 'img')
  canvas.setAttribute('aria-label', `${metric.title} chart. The numbers are ${where}.`)
  box.replaceChildren(canvas)

  const { points } = metric
  const best = points.indexOf(bestPoint(metric))
  const only = <T,>(special: T, usual: T): T[] => points.map((_, i) => (i === best ? special : usual))

  const chart = new Chart(canvas, {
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
        y: { beginAtZero: false, grace: '8%', ticks: { maxTicksLimit: 5, ...(metric.whole ? { precision: 0 } : {}), callback: (value) => (metric.tick ?? metric.format ?? ((n: number) => n.toLocaleString()))(Number(value)) } },
      },
      layout: { padding: { top: 8, right: 12 } }, // room for a best at the very edge
    },
  })
  charts.set(box, chart)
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

// Fills in the line about how far you have come, and the one about your best.
function describe(metric: Metric, trend: HTMLElement, key: HTMLElement): void {
  const { text, better } = describeTrend(metric)
  trend.replaceChildren(...(better ? [renderIcon('chart', 'icon')] : []), el('span', undefined, text))
  trend.classList.toggle('better', better)
  const best = bestPoint(metric)
  key.replaceChildren(el('span', 'best-mark'), el('span', undefined, `Best: ${show(metric, best.value)} on ${formatDate(best.date)}`))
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
    title.textContent = metric.title
    buttons.forEach((button, i) => {
      button.classList.toggle('selected', metrics[i] === metric)
      button.setAttribute('aria-pressed', String(metrics[i] === metric))
    })
    describe(metric, trend, key)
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
  clearCharts()
  container.replaceChildren()
  container.classList.add('progress-page')
  const redraw = (): void => {
    container.classList.remove('entering') // don't play the entrance again
    renderProgress(container, profile, exerciseId, false)
  }

  const allEntries = getEntries(profile.id) // newest first
  const tests = getTestResults(profile.id)
  if (allEntries.length === 0 && tests.length === 0) {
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
  else drawEverything(container, allEntries, tests, nameOf, units)

  // --- The workouts themselves (none if you have only done challenges) ---
  if (entries.length > 0) {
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
  }

  if (arrived) {
    if (exerciseId) window.scrollTo(0, 0) // the list you came from may have been scrolled down
    countUp(container)
  }
}

// How to plot one physical challenge, with the best result of each day.
function testMetric({ name, kind }: FitnessTest, results: TestResult[], units: Units): Metric {
  const points = testsByDay(kind, results)
  const format = (value: number): string => formatTest(kind, value, units.weight)
  const base = { label: name, title: name, unit: '', points }
  if (kind === 'reps') return { ...base, unit: 'reps', whole: true }
  if (kind === 'time' || kind === 'longtime' || kind === 'hold') return { ...base, format, whole: true, lowerIsBetter: lowerIsBetter(kind) }
  if (kind === 'jump') return { ...base, format, tick: (cm) => `${round2(cm / 100)} m` }
  return { ...base, unit: units.weight === 'lb' ? 'lbs' : 'kg', points: points.map((p) => ({ ...p, value: kgToUnit(p.value, units.weight) })) }
}

// Adds a graph for each physical challenge that has been done.
function renderTestCharts(area: HTMLElement, tests: TestResult[], units: Units): void {
  let position = 0
  for (const test of FITNESS_TESTS) {
    const own = tests.filter((r) => r.test === test.id)
    if (own.length === 0) continue
    const metric = testMetric(test, own, units)
    const section = el('section', 'test-chart')
    section.style.setProperty('--i', String(Math.min(position++, 8)))
    const head = el('div', 'icon-row')
    const text = el('div', 'icon-row-text')
    const trend = el('p', 'trend')
    text.append(el('h3', undefined, test.name), trend)
    head.append(renderTestBadge(test.kind), text)
    const key = el('p', 'chart-key')
    describe(metric, trend, key)
    section.append(head)
    area.append(section)
    if (metric.points.length > 1) {
      const box = el('div', 'chart-box')
      section.append(box, key)
      drawChart(box, metric, TEST_COLOURS[test.kind], 'on the Challenge page')
    } else {
      // One day is only a dot, so wait until there is something to compare.
      trend.textContent = 'Do this challenge on another day to see your graph.'
      section.append(key)
    }
  }
}

// The kind of exercise chosen under "Your exercises", if any. Remembered so it is
// still open when you come back from looking at one of them.
let chosenType: ExerciseType | 'tests' | null = null

// "Your exercises": choose Cardio, Weights or Body Weight, and the ones you have
// logged slide open underneath. "Challenges" shows a graph for each physical one.
// Choosing the same one again closes it.
function renderExercisePicker(container: HTMLElement, entries: Entry[], tests: TestResult[], nameOf: (id: string) => string, units: Units, onChoose: () => void): void {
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

  const testCount = new Set(tests.map((r) => r.test)).size
  const testBar = el('button', 'type-choice tests')
  testBar.type = 'button'
  const testIcon = el('span', 'icon-badge jump')
  testIcon.append(renderIcon('stopwatch', 'icon'))
  testBar.append(testIcon, el('span', undefined, 'Challenges'), el('span', 'choice-count', testCount === 0 ? 'None yet' : `${testCount} done`))
  testBar.addEventListener('click', () => choose(chosenType === 'tests' ? null : 'tests'))
  choices.append(testBar)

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
    testBar.setAttribute('aria-pressed', String(chosenType === 'tests'))
    clearCharts(area)
    if (chosenType === 'tests') {
      drawTests()
      return
    }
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

  function drawTests(): void {
    area.replaceChildren()
    hint.textContent = testCount > 0 ? 'How your physical challenges are going.' : 'Choose what you want to look at.'
    if (testCount > 0) return renderTestCharts(area, tests, units)
    const go = iconButton('', 'stopwatch', 'Go to Challenge')
    go.type = 'button'
    go.addEventListener('click', () => navigate('stopwatch'))
    const none = el('div', 'none-logged')
    none.append(el('p', 'hint', 'No challenges completed yet.'), go)
    area.append(none)
  }

  function choose(type: ExerciseType | 'tests' | null): void {
    const before = area.offsetHeight
    chosenType = type
    area.classList.add('revealing') // the rows slide in, but not when the page is only redrawn
    draw()
    onChoose()
    if (reducedMotion()) return
    area.animate(
      [{ height: `${before}px`, overflow: 'hidden' }, { height: `${area.offsetHeight}px`, overflow: 'hidden' }],
      { duration: 320, easing: 'cubic-bezier(0.2, 0.7, 0.3, 1)' },
    )
  }

  card.append(iconHeading('trophy', 'Your exercises'), hint, choices, area)
  container.append(card)
  draw() // once it is on the page, as the charts need to know their size
}

// Everything: totals, your exercises, and a graph of the weight lifted per day. While
// Cardio is chosen, the total and the graph are of the distance travelled instead, and
// while Body Weight is chosen, of the reps done. For Challenges
// it is how many have been done, with no graph underneath as each one has its own.
function drawEverything(container: HTMLElement, entries: Entry[], tests: TestResult[], nameOf: (id: string) => string, units: Units): void {
  container.append(el('h1', undefined, 'Progress'))

  const lifted = volumeByDay(onlyWeights(entries)).map((p) => ({ ...p, value: kgToUnit(p.value, units.weight) }))
  const days = daysTrained(entries)
  const tiles = el('div', 'stats')
  const daysTile = statTile('calendar', days === 1 ? 'day trained' : 'days trained', days.toLocaleString(), true)
  const total = Math.round(lifted.reduce((sum, p) => sum + p.value, 0))
  const liftedTile = total > 0 ? statTile('dumbbell', `${units.weight} lifted in total`, total.toLocaleString(), true) : null
  container.append(tiles)

  const travelled = distanceByDay(onlyCardio(entries)).map((p) => ({ ...p, value: kmToUnit(p.value, units.distance) }))
  const distance = round2(travelled.reduce((sum, p) => sum + p.value, 0))
  const distanceTile = statTile('pulse', 'total distance travelled', `${distance.toLocaleString()} ${units.distance}`)
  const daily = repsByDay(onlyBodyweight(entries))
  const reps = daily.reduce((sum, p) => sum + p.value, 0)
  const repsTile = statTile('body', 'total reps done', reps.toLocaleString())

  const testsTile = statTile('stopwatch', tests.length === 1 ? 'challenge completed' : 'challenges completed', tests.length.toLocaleString())

  // What to show for each choice: the total beside the days trained, and the graph.
  const views: Record<ExerciseType | 'tests', { tile: HTMLElement | null; metric?: Metric }> = {
    cardio: { tile: distanceTile, metric: { label: 'Distance', title: 'Total distance travelled per day', unit: units.distance, points: travelled } },
    weights: { tile: liftedTile, metric: { label: 'Weight', title: 'Weight lifted per day', unit: units.weight, points: lifted } },
    bodyweight: { tile: repsTile, metric: { label: 'Reps', title: 'Total reps done per day', unit: 'reps', whole: true, points: daily } },
    tests: { tile: testsTile },
  }
  const overview = el('div', 'overview-chart')
  let showing: keyof typeof views | null = null
  function drawOverview(): void {
    const wanted = chosenType ?? 'weights'
    if (wanted === showing) return
    const changed = showing !== null
    showing = wanted
    const { tile, metric } = views[wanted]
    tiles.replaceChildren(daysTile, ...(tile ? [tile] : []))
    clearCharts(overview)
    overview.replaceChildren()
    // One day is only a dot, so wait until there is something to compare.
    if (wanted !== 'tests' && metric && metric.points.length > 1) renderChartCard(overview, [metric], TYPE_COLOURS[wanted], false)
    if (changed && !reducedMotion()) for (const part of [tile, overview]) part?.animate([{ opacity: 0 }, { opacity: 1 }], 350)
  }

  renderExercisePicker(container, entries, tests, nameOf, units, drawOverview)
  container.append(overview)
  drawOverview()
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
