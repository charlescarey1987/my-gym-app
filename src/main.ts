import './style.css'
import { el } from './dom.ts'
import { getRoute, navigate, onRouteChange, ROUTES } from './router.ts'
import { renderExerciseSettings } from './screens/exercise-settings.ts'
import { renderExercises } from './screens/exercises.ts'
import { renderHistory } from './screens/history.ts'
import { renderHome } from './screens/home.ts'
import { renderSignIn } from './screens/sign-in.ts'
import { getAuthState, initAuth, isRecovering } from './auth.ts'
import { renderNewPassword } from './screens/new-password.ts'
import { renderSyncChoice } from './screens/sync-choice.ts'
import { getSyncStatus, onSyncStatus, startSync, syncNow } from './sync.ts'
import { renderLog } from './screens/log.ts'
import { renderProfiles } from './screens/profiles.ts'
import { renderProfileSettings } from './screens/profile-settings.ts'
import { renderProgress } from './screens/progress.ts'
import { renderWorkout } from './screens/workout.ts'
import { renderPinGate } from './screens/pin-gate.ts'
import { renderViewProfile } from './screens/view-profile.ts'
import { lockAll, needsPin } from './pin.ts'
import { initUpdateBanner } from './update-banner.ts'
import { getActiveProfileId, getProfiles, setActiveProfileId } from './storage.ts'

const app = document.querySelector<HTMLDivElement>('#app')!

// Draws the whole app. Runs on start, and again whenever the profile or
// screen changes.
function render(): void {
  // Came from a "reset your password" email: choose a new password first.
  if (isRecovering()) {
    const gate = el('main')
    app.replaceChildren(gate)
    renderNewPassword(gate)
    return
  }

  // Online sync set up but nobody signed in: show the sign-in screen first.
  const auth = getAuthState()
  if (auth !== 'signed-in') {
    lockAll() // signing out locks every PIN-protected profile too
    const gate = el('main')
    app.replaceChildren(gate)
    if (auth === 'signed-out') {
      // Forget who was last using the app, so the next sign-in starts at "Who's training?".
      // (Not done while 'loading', or reopening the app would forget it every time.)
      setActiveProfileId(null)
      renderSignIn(gate)
    }
    return
  }

  // First sync on a device that already has data: ask what to do with it.
  if (getSyncStatus().state === 'choose') {
    const gate = el('main')
    app.replaceChildren(gate)
    renderSyncChoice(gate)
    return
  }

  const activeId = getActiveProfileId()
  const profile = getProfiles().find((p) => p.id === activeId)

  const main = el('main')
  app.replaceChildren(main)

  // No profile chosen yet: show the profile picker (no tab bar). Reaching this
  // screen locks every PIN-protected profile again.
  if (!profile) {
    lockAll()
    renderProfiles(main, render)
    return
  }

  // A profile with a PIN stays locked until the PIN is typed (once per session).
  if (needsPin(profile)) {
    renderPinGate(main, profile, render, () => {
      setActiveProfileId(null)
      render()
    })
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
    case 'exercise-settings':
      renderExerciseSettings(main, param)
      break
    case 'view':
      renderViewProfile(main, profile, param)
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
  // A workout counts as part of Log; Settings as part of Home; an exercise's settings as part of Exercises.
  const activeTab =
    route === 'workout' ? 'log' : route === 'settings' || route === 'view' ? 'home' : route === 'exercise-settings' ? 'exercises' : route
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

// Changes that arrive from another device redraw the screen, unless you are in
// the middle of typing (that would wipe what you typed); the next screen change
// shows them instead.
function renderUnlessTyping(): void {
  const active = document.activeElement
  if (active && app.contains(active) && /^(INPUT|TEXTAREA|SELECT)$/.test(active.tagName)) return
  render()
}

let wasChoosing = false
onSyncStatus(() => {
  const choosing = getSyncStatus().state === 'choose'
  if (choosing !== wasChoosing) {
    wasChoosing = choosing
    render()
  }
})

initAuth(() => {
  render()
  void syncNow() // just signed in (or out): sync, or find there is nothing to sync
})
onRouteChange(render)
render()
startSync(renderUnlessTyping)
initUpdateBanner()
