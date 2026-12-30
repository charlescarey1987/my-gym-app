// A card with Export / Import buttons. It is used on the Settings screen and on the
// profile picker (so you can restore a backup before any profile exists).

import { parseBackup } from '../backup.ts'
import { todayLocal } from '../dates.ts'
import { el } from '../dom.ts'
import { iconHeading } from '../icons.ts'
import { getAllData, replaceAllData } from '../storage.ts'
import { syncConfigured } from '../supabase.ts'

const MAX_FILE_BYTES = 5 * 1024 * 1024 // browsers only keep about 5 MB anyway

// Saves the text as a file download.
function downloadFile(filename: string, content: string): void {
  const blob = new Blob([content], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const link = el('a')
  link.href = url
  link.download = filename
  document.body.append(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(url)
}

// `onDataChanged` runs after a successful import so the screen can redraw.
export function renderBackupCard(container: HTMLElement, onDataChanged: () => void): void {
  const card = el('section', 'card')
  card.append(iconHeading('save', 'Backup'))
  card.append(
    el(
      'p',
      'hint',
      syncConfigured
        ? 'Your workouts are saved online when you are signed in. You can also keep your own copy: export a backup file, and import it to restore.'
        : 'Your workouts are stored in this browser only. Export a backup file now and then (and before clearing browser data), and import it to restore.',
    ),
  )

  const error = el('p', 'error')
  error.setAttribute('role', 'alert')
  const success = el('p', 'success')
  success.setAttribute('role', 'status')

  const exportButton = el('button', undefined, 'Export backup')
  exportButton.type = 'button'
  exportButton.addEventListener('click', () => {
    error.textContent = ''
    const data = getAllData()
    downloadFile(`gym-buddy-backup-${todayLocal()}.json`, JSON.stringify(data, null, 2))
    success.textContent = `Exported ${data.profiles.length} profile(s) and ${data.entries.length} workout entries.`
  })

  // The file picker is hidden; the "Import backup" button opens it.
  const fileInput = el('input')
  fileInput.type = 'file'
  fileInput.accept = '.json,application/json'
  fileInput.hidden = true

  const importButton = el('button', undefined, 'Import backup')
  importButton.type = 'button'
  importButton.addEventListener('click', () => fileInput.click())

  fileInput.addEventListener('change', async () => {
    error.textContent = ''
    success.textContent = ''
    const file = fileInput.files?.[0]
    fileInput.value = '' // lets you pick the same file again later
    if (!file) return

    if (file.size > MAX_FILE_BYTES) {
      error.textContent = 'That file is too large to be a backup.'
      return
    }

    const result = parseBackup(await file.text())
    if (typeof result === 'string') {
      error.textContent = result
      return
    }

    const when = result.exportedAt ? ` made on ${result.exportedAt.slice(0, 10)}` : ''
    const ok = confirm(
      `Replace ALL data on this device with the backup${when}?\n\n` +
        `The backup has ${result.profiles.length} profile(s), ${result.exercises.length} exercises and ${result.entries.length} workout entries.\n` +
        `Anything not in the backup will be lost. Tip: export a backup of your current data first.`,
    )
    if (!ok) return

    try {
      replaceAllData(result)
    } catch {
      error.textContent = "Couldn't save the backup (the browser may be out of space). Your existing data is unchanged."
      return
    }
    onDataChanged()
  })

  const row = el('div', 'button-row')
  row.append(exportButton, importButton)
  card.append(row, error, success, fileInput)
  container.append(card)
}
