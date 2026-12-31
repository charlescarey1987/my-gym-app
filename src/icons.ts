// Simple line icons for the tab bar and Home, drawn on a 24 x 24 grid.

import { el } from './dom.ts'
import type { TestKind } from './fitness-tests.ts'
import type { ExerciseType } from './types.ts'

const PATHS = {
  home: 'M3 11l9-8 9 8M5 9.5V21h5v-6h4v6h5V9.5',
  dumbbell: 'M7 12h10M7 6v12M17 6v12M3.5 9v6M20.5 9v6',
  clipboard: 'M9 4H6v17h12V4h-3M9 2.5h6v4H9zM9 11.5h6M9 15.5h6',
  chart: 'M4 4v16h16M8 15l4-4 3 2.5L20 8',
  stopwatch: 'M12 6.5a7.25 7.25 0 100 14.5 7.25 7.25 0 000-14.5zM12 10v4l2.5 1.5M9.5 2.5h5M12 2.5v4M18.5 7l1.5-1.5',
  calendar: 'M4.5 6h15v14h-15zM4.5 10.5h15M8.5 3.5v4M15.5 3.5v4',
  flame: 'M12 3c.5 3.5 5.5 5.5 5.5 11a5.5 5.5 0 01-11 0c0-2 .9-3.4 2-4.5.3 1.6 1 2.4 1.8 2.8C10 9 10.5 5.5 12 3z',
  trophy: 'M8 4h8v5a4 4 0 01-8 0zM8 5.5H4.5c0 3 1.3 4.5 3.7 4.8M16 5.5h3.5c0 3-1.3 4.5-3.7 4.8M12 13v4M10 17h4v3.5h-4zM8 20.5h8',
  pulse: 'M3 12h4l2.5-6 4.5 12 2.5-6H21',
  body: 'M12 7.5A2.25 2.25 0 1012 3a2.25 2.25 0 000 4.5zM5 5l3.5 5h7L19 5M9 10v5l-1 6M15 10v5l1 6M9 15h6',
  bolt: 'M13 3L5.5 13.5H11L10 21l8-11h-5.5z',
  save: 'M12 4v11M7.5 11l4.5 4.5 4.5-4.5M4.5 20h15',
  settings: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 5a2 2 0 100 4 2 2 0 000-4zM9 15a2 2 0 100 4 2 2 0 000-4z',
  shield: 'M12 3l7.5 3v5.5c0 4.5-3 8-7.5 9.5-4.5-1.5-7.5-5-7.5-9.5V6zM9 12l2 2 4-4',
  exit: 'M10 4H5v16h5M15 8l4 4-4 4M19 12H9.5',
  user: 'M12 4a4 4 0 100 8 4 4 0 000-8zM4.5 20.5c.6-4 3.6-6 7.5-6s6.9 2 7.5 6',
  camera: 'M4 7.5h4l1.5-2.5h5L16 7.5h4v12H4zM12 10a3.25 3.25 0 100 6.5A3.25 3.25 0 0012 10z',
  image: 'M4 5h16v14H4zM4 16l4.5-4.5 3.5 3.5 3-3 5 4.5M9 8.5h.01',
  scale: 'M3 8.5h18v7H3zM7 8.5v3M11 8.5v4M15 8.5v3M19 8.5v3',
  lock: 'M5.5 11h13v9.5h-13zM8.5 11V7.5a3.5 3.5 0 017 0V11M12 15v2',
  cloud: 'M7.5 18.5a4.25 4.25 0 01-.5-8.45 5.5 5.5 0 0110.7 1.2A3.65 3.65 0 0117 18.5z',
  sync: 'M19.5 11a7.75 7.75 0 00-14-3.5M5 4v4h4M4.5 13a7.75 7.75 0 0014 3.5M19 20v-4h-4',
  alert: 'M12 4l9 16H3zM12 10v4.5M12 17.25v.01',
  play: 'M8 5l11 7-11 7z',
  pause: 'M8.5 5v14M15.5 5v14',
  reset: 'M5 12a7 7 0 107-7H7M10 2L7 5l3 3',
  pencil: 'M4 20l1-4L16 5l3 3L8 19zM14 7l3 3',
  trash: 'M4.5 7h15M9 7V4h6v3M6.5 7l1 13.5h9l1-13.5M10.5 11v5.5M13.5 11v5.5',
  up: 'M6 15l6-6 6 6',
  down: 'M6 9l6 6 6-6',
  plus: 'M12 5v14M5 12h14',
  search: 'M10.5 4a6.5 6.5 0 100 13 6.5 6.5 0 000-13zM15.5 15.5L20 20',
  check: 'M6 12.5l4 4 8-9',
} as const

export type IconName = keyof typeof PATHS

export function renderIcon(name: IconName, className = 'tab-icon'): SVGSVGElement {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  svg.setAttribute('viewBox', '0 0 24 24')
  svg.setAttribute('class', className)
  svg.setAttribute('aria-hidden', 'true') // the label next to it says what it is
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path')
  path.setAttribute('d', PATHS[name])
  svg.append(path)
  return svg
}

// The icon that stands for each kind of exercise.
const TYPE_ICONS: Record<ExerciseType, IconName> = { cardio: 'pulse', weights: 'dumbbell', bodyweight: 'body' }

// An icon on a softly coloured square. Each kind of exercise has its own colour.
export function renderTypeBadge(type: ExerciseType): HTMLElement {
  const badge = el('span', `icon-badge ${type}`)
  badge.append(renderIcon(TYPE_ICONS[type], 'icon'))
  return badge
}

// The same for a physical challenge.
const TEST_ICONS: Record<TestKind, [icon: IconName, colour: string]> = {
  reps: ['body', 'bodyweight'],
  time: ['pulse', 'cardio'],
  longtime: ['pulse', 'cardio'],
  hold: ['body', 'bodyweight'],
  grip: ['dumbbell', 'weights'],
  jump: ['scale', 'jump'],
}
export function renderTestBadge(kind: TestKind): HTMLElement {
  const [icon, colour] = TEST_ICONS[kind]
  const badge = el('span', `icon-badge ${colour}`)
  badge.append(renderIcon(icon, 'icon'))
  return badge
}

// A card heading with an icon in front of it.
export function iconHeading(icon: IconName, text: string): HTMLHeadingElement {
  const heading = el('h2', `icon-heading ${icon}`)
  heading.append(renderIcon(icon, 'icon'), el('span', undefined, text))
  return heading
}

// Puts an icon in front of a button's text.
export function iconButton(className: string, icon: IconName, text: string): HTMLButtonElement {
  const button = el('button', `with-icon ${className}`)
  button.append(renderIcon(icon, 'icon'), el('span', undefined, text))
  return button
}
