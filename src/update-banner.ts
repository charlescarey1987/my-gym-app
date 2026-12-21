// Tells you when a new version of the app is ready, and lets you switch to it.
// The app caches itself so it works offline, which means a phone can keep
// showing an old copy. This registers the cache (service worker), checks for a
// new version now and then, and shows a banner when one has been downloaded.

import { registerSW } from 'virtual:pwa-register'

const CHECK_EVERY_MS = 60 * 60 * 1000 // also checked whenever the app is reopened

// The banner lives outside #app, because #app is redrawn constantly.
function showBanner(onUpdate: () => void): void {
  if (document.querySelector('.update-banner')) return

  const banner = document.createElement('div')
  banner.className = 'update-banner'
  banner.setAttribute('role', 'status')

  const text = document.createElement('span')
  text.textContent = 'A new version is available.'

  const update = document.createElement('button')
  update.className = 'primary'
  update.textContent = 'Update'
  update.addEventListener('click', () => {
    update.disabled = true
    update.textContent = 'Updating…'
    onUpdate() // reloads the page into the new version
  })

  const later = document.createElement('button')
  later.textContent = 'Later'
  later.addEventListener('click', () => banner.remove())

  banner.append(text, update, later)
  document.body.append(banner)
}

export function initUpdateBanner(): void {
  const updateNow = registerSW({
    onNeedRefresh() {
      showBanner(() => void updateNow(true))
    },
    onRegisteredSW(_url, registration) {
      if (!registration) return
      const check = (): void => void registration.update().catch(() => {}) // offline: try again later
      setInterval(check, CHECK_EVERY_MS)
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') check()
      })
    },
  })
}
