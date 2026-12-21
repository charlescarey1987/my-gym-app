import './style.css'
import { el } from './dom.ts'
import { getRoute, navigate, onRouteChange, ROUTES } from './router.ts'
import { renderExercises } from './screens/exercises.ts'
import { renderHistory } from './screens/history.ts'
import { renderHome } from './screens/home.ts'
import { renderLog } from './screens/log.ts'
import { renderProfiles } from './screens/profiles.ts'
import { renderProfileSettings } from './screens/profile-settings.ts'
import { renderProgress } from './screens/progress.ts'
import { renderWorkout } from './screens/workout.ts'
import { getActiveProfileId, getProfiles, setActiveProfileId } from './storage.ts'

const app = document.querySelector<HTMLDivElement>('#app')!

// Draws the whole app. Runs on start, and again whenever the profile or
// screen changes.
function render(): void {
  const activeId = getActiveProfileId()
  const profile = getProfiles().find((p) => p.id === activeId)

  const main = el('main')
  app.replaceChildren(main)

  // No profile chosen yet: show the profile picker (no tab bar).
  if (!profile) {
    renderProfiles(main, render)
    return
  }

  const { route, param } = getRoute()
  main.classList.add('has-tabs')

  switch (route) {
    case 'home':
      renderHome(
        main,
        profile,
        () => {
          setActiveProfileId(null)
          render()
        },
        render,
      )
      break
    case 'log':
      renderLog(main, profile, param)
      break
    case 'exercises':
      renderExercises(main, profile)
      break
    case 'workout':
      renderWorkout(main, profile, param)
      break
    case 'settings':
      renderProfileSettings(main, profile)
      break
    case 'history':
      renderHistory(main, profile)
      break
    case 'progress':
      renderProgress(main, profile)
      break
  }

  // Bottom tab bar
  const nav = el('nav', 'tabs')
  nav.setAttribute('aria-label', 'Main')
  // A workout counts as part of Log; Settings counts as part of Home.
  const activeTab = route === 'workout' ? 'log' : route === 'settings' ? 'home' : route
  for (const item of ROUTES) {
    const tab = el('button', 'tab')
    tab.append(el('span', 'tab-icon', item.icon), el('span', undefined, item.label))
    if (item.route === activeTab) {
      tab.classList.add('active')
      tab.setAttribute('aria-current', 'page')
    }
    tab.addEventListener('click', () => navigate(item.route))
    nav.append(tab)
  }
  app.append(nav)
}

onRouteChange(render)
render()
