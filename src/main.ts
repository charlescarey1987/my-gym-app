import '@fontsource/poppins/latin-600.css'
import '@fontsource/poppins/latin-700.css'
import './style.css'
import { el } from './dom.ts'
import { renderIcon } from './icons.ts'
import { getRoute, navigate, onRouteChange, ROUTES } from './router.ts'
import { getAccess, onAccessChange } from './access.ts'
import { renderAdmin } from './screens/admin.ts'
import { renderBlocked } from './screens/blocked.ts'
import { renderExerciseSettings } from './screens/exercise-settings.ts'
import { renderExercises } from './screens/exercises.ts'
import { renderHome } from './screens/home.ts'
import { renderSignIn } from './screens/sign-in.ts'
import { getAccountName, getAuthState, getSignedInAt, getSignedInUserId, initAuth, isRecovering, signOut } from './auth.ts'
import { renderNewPassword } from './screens/new-password.ts'
import { renderSyncChoice } from './screens/sync-choice.ts'
import { getSyncStatus, onSyncStatus, startSync, syncNow } from './sync.ts'
import { renderLog } from './screens/log.ts'
import { COLOURS, renderProfiles } from './screens/profiles.ts'
import { renderProfileSettings } from './screens/profile-settings.ts'
import { renderProgress } from './screens/progress.ts'
import { renderStopwatchScreen } from './screens/stopwatch.ts'
import { renderTemplatesPage } from './screens/templates-page.ts'
import { renderWorkout } from './screens/workout.ts'
import { renderPinGate } from './screens/pin-gate.ts'
import { lockAll, needsPin } from './pin.ts'
import { initUpdateBanner } from './update-banner.ts'
import { decideStart } from './start-profile.ts'
import {
  addProfile,
  clearDrafts,
  getActiveProfileId,
  getLastProfileId,
  getProfiles,
  getSyncCursor,
  getSyncUser,
  getUnfinishedTemplate,
  onLocalChange,
  setActiveProfileId,
} from './storage.ts'

const app = document.querySelector<HTMLDivElement>('#app')!

// True until a profile has been opened since signing in (or starting the app).
// After that, deleting a profile or leaving its PIN screen must show the picker.
let autoOpen = true
// True while the "Loading" screen is up, waiting for the first sync.
let waitingForSync = false

// Tries to skip "Who's training?" after signing in. Returns 'open' if a profile
// was opened, 'wait' if the sync has to finish first, or 'pick' to ask.
function openStartProfile(): 'open' | 'wait' | 'pick' {
  const sync = getSyncStatus()
  const start = decideStart({
    profiles: getProfiles(),
    lastProfileId: getLastProfileId(),
    accountName: getAccountName(),
    // Data left on this device by a different account must not be opened.
    dataIsOurs: getSyncCursor() !== null && getSyncUser() === getSignedInUserId(),
    syncing: sync.state === 'syncing',
    syncedSinceSignIn: sync.lastSyncedAt !== null && sync.lastSyncedAt >= getSignedInAt(),
  })
  if (start.kind === 'wait' || start.kind === 'pick') return start.kind
  try {
    setActiveProfileId(start.kind === 'open' ? start.profileId : addProfile(start.name, COLOURS[0]).id)
  } catch {
    return 'pick' // the browser is out of space
  }
  navigate('home')
  return 'open'
}

// A page plays its entrance animation when you arrive on it, but not when it is
// only redrawn (e.g. after a sync). Opening the app can draw it twice in a row,
// so a redraw straight after arriving still counts as arriving.
let lastScreen = ''
let arrivedAt = 0

function justArrived(screen: string): boolean {
  if (screen !== lastScreen) arrivedAt = performance.now()
  lastScreen = screen
  return performance.now() - arrivedAt < 300
}

// Draws the whole app. Runs on start, and again whenever the profile or
// screen changes.
function render(): void {
  waitingForSync = false
  const previousScreen = lastScreen
  lastScreen = '' // stays empty on the screens shown before a profile is open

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
      // Close the open profile. The next sign-in decides again which one to open.
      // (Not done while 'loading', or reopening the app would close it every time.)
      setActiveProfileId(null)
      autoOpen = true
      clearDrafts() // unsaved template workouts are only kept until sign-out
      lastScreen = previousScreen
      if (justArrived('sign-in')) gate.classList.add('entering')
      renderSignIn(gate)
    }
    return
  }

  // Blocked by an administrator: nothing else can be opened.
  if (getAccess() === 'blocked') {
    lockAll()
    const gate = el('main')
    app.replaceChildren(gate)
    renderBlocked(gate)
    return
  }

  // First sync on a device that already has data: ask what to do with it.
  if (getSyncStatus().state === 'choose') {
    const gate = el('main')
    app.replaceChildren(gate)
    renderSyncChoice(gate)
    return
  }

  if (autoOpen && !getActiveProfileId() && openStartProfile() === 'wait') {
    waitingForSync = true
    const gate = el('main')
    gate.append(el('p', 'hint', 'Loading your workouts…'))
    app.replaceChildren(gate)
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
    lastScreen = previousScreen
    if (justArrived('profiles')) main.classList.add('entering')
    renderProfiles(main, render)
    return
  }

  autoOpen = false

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
  lastScreen = previousScreen
  const arrived = justArrived(`${profile.id}/${route}/${param ?? ''}`)

  if (arrived) main.classList.add('entering')

  switch (route) {
    case 'home':
      renderHome(main, profile, arrived)
      break
    case 'log':
      renderLog(main, profile, param, arrived)
      break
    case 'exercises':
      renderExercises(main, profile, arrived)
      break
    case 'workout':
      renderWorkout(main, profile, param)
      break
    case 'settings':
      renderProfileSettings(main, profile, render)
      break
    case 'exercise-settings':
      renderExerciseSettings(main, param)
      break
    case 'templates':
      renderTemplatesPage(main, profile, arrived)
      break
    case 'progress':
      renderProgress(main, profile, param, arrived)
      break
    case 'admin':
      renderAdmin(main)
      break
    case 'stopwatch':
      renderStopwatchScreen(main)
      break
  }

  // Bottom tab bar
  const nav = el('nav', 'tabs')
  nav.setAttribute('aria-label', 'Main')
  // Logging and an exercise's settings count as part of Exercises; a workout as part of Templates; Settings and Administrator as part of Home.
  const activeTab =
    route === 'settings' || route === 'admin' ? 'home' : route === 'workout' ? 'templates' : route === 'log' || route === 'exercise-settings' ? 'exercises' : route
  for (const item of ROUTES) {
    const tab = el('button', 'tab')
    tab.append(renderIcon(item.icon), el('span', undefined, item.label))
    if (item.route === activeTab) {
      tab.classList.add('active')
      tab.setAttribute('aria-current', 'page')
    }
    tab.addEventListener('click', () => navigate(item.route))
    nav.append(tab)
  }
  const bar = el('div', 'bottom-bar')
  bar.append(nav)
  app.append(bar)
  updateReturnButton()
}

// Shows "Return to Exercise Plan" above the tab bar while a template workout is part
// filled in, on every page except that template's own.
function updateReturnButton(): void {
  document.querySelector('.return-template')?.remove()
  const profileId = getActiveProfileId()
  const bar = document.querySelector('.bottom-bar')
  const template = profileId && bar ? getUnfinishedTemplate(profileId) : null
  if (!bar || !template) return
  const { route, param } = getRoute()
  if (route === 'workout' && param === template.id) return

  const button = el('button', 'primary return-template', 'Return to Exercise Plan')
  button.setAttribute('aria-label', `Return to Exercise Plan: ${template.name}`)
  button.addEventListener('click', () => navigate('workout', template.id))
  bar.prepend(button)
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
  } else if (waitingForSync && getSyncStatus().state !== 'syncing') {
    render() // the first sync finished (or failed): open a profile or ask
  }
})

initAuth(() => {
  // Just signed in (or out): sync, or find there is nothing to sync. Started
  // before drawing, so the screen knows a sync is on its way.
  void syncNow()
  render()
})
// Blocked, unblocked, made an administrator, or the account was deleted.
onAccessChange(() => {
  if (getAccess() === 'gone') void signOut()
  else render()
})
onRouteChange(render)
onLocalChange(updateReturnButton) // e.g. that template was just deleted
render()
startSync(renderUnlessTyping)
initUpdateBanner()
