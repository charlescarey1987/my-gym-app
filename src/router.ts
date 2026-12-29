// A tiny router: the current screen is stored in the page address after the
// "#" (e.g. index.html#progress). That means the browser's Back button works
// and refreshing the page keeps you on the same screen.
// Some screens also carry an id, e.g. "#workout/<template id>".

import type { IconName } from './icons.ts'

export type Route = 'home' | 'log' | 'exercises' | 'templates' | 'progress' | 'stopwatch' | 'workout' | 'settings' | 'exercise-settings' | 'admin'

// The screens that have a button on the tab bar ('log' is reached by tapping an
// exercise, 'workout' is reached from a
// template, 'settings' from a button at the bottom of Home, 'exercise-settings'
// from the cog on an exercise, 'admin' from Home for administrators).
export type TabRoute = Exclude<Route, 'log' | 'workout' | 'settings' | 'exercise-settings' | 'admin'>

export const ROUTES: { route: TabRoute; label: string; icon: IconName }[] = [
  { route: 'home', label: 'Home', icon: 'home' },
  { route: 'exercises', label: 'Exercises', icon: 'dumbbell' },
  { route: 'templates', label: 'Exercise Plans', icon: 'clipboard' },
  { route: 'progress', label: 'Progress', icon: 'chart' },
  { route: 'stopwatch', label: 'Stop Watch', icon: 'stopwatch' },
]

export interface CurrentRoute {
  route: Route
  param: string | null // the id after the slash, if there is one
}

export function getRoute(): CurrentRoute {
  const [name, rawParam] = location.hash.replace('#', '').split('/')
  const known = name === 'log' || name === 'workout' || name === 'settings' || name === 'exercise-settings' || name === 'admin' || ROUTES.some((r) => r.route === name)
  if (name === 'history') return { route: 'progress', param: null } // History is now part of Progress
  if (!known) return { route: 'home', param: null }

  let param: string | null = null
  if (rawParam) {
    try {
      param = decodeURIComponent(rawParam)
    } catch {
      param = null // a damaged address: treat as no id
    }
  }
  return { route: name as Route, param }
}

export function navigate(route: Route, param?: string): void {
  location.hash = param ? `${route}/${encodeURIComponent(param)}` : route
}

// Call `callback` whenever the address changes to another screen.
export function onRouteChange(callback: () => void): void {
  window.addEventListener('hashchange', callback)
}
