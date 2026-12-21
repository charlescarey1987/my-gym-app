// Profile PINs. A PIN is never stored: we keep a salted, deliberately slow hash
// (PBKDF2), so the saved value can't simply be read back.
//
// IMPORTANT LIMIT: all the profiles share one household login, so a PIN is an
// app-level lock. It stops someone picking your profile by accident or out of
// curiosity. It is not strong protection against someone determined with the
// household login and browser tools.

import type { Profile } from './types.ts'

export const PIN_PATTERN = /^\d{4,8}$/
export const PIN_RULE = 'A PIN is 4 to 8 digits.'
const ITERATIONS = 150_000

function toBase64(bytes: Uint8Array): string {
  let text = ''
  for (const b of bytes) text += String.fromCharCode(b)
  return btoa(text)
}

function fromBase64(text: string): Uint8Array {
  return Uint8Array.from(atob(text), (c) => c.charCodeAt(0))
}

async function derive(pin: string, salt: Uint8Array): Promise<string> {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveBits'])
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt: salt as BufferSource, iterations: ITERATIONS },
    key,
    256,
  )
  return toBase64(new Uint8Array(bits))
}

export async function createPin(pin: string): Promise<{ pinHash: string; pinSalt: string }> {
  const salt = crypto.getRandomValues(new Uint8Array(16))
  return { pinHash: await derive(pin, salt), pinSalt: toBase64(salt) }
}

export async function verifyPin(profile: Pick<Profile, 'pinHash' | 'pinSalt'>, pin: string): Promise<boolean> {
  if (!profile.pinHash || !profile.pinSalt) return true // no PIN set
  try {
    return (await derive(pin, fromBase64(profile.pinSalt))) === profile.pinHash
  } catch {
    return false
  }
}

// --- Which PIN-locked profiles have been opened in this browser session ---
// (Closing the tab or app locks them again.)

const UNLOCKED_KEY = 'gym.unlocked'

function unlockedIds(): string[] {
  try {
    const parsed: unknown = JSON.parse(sessionStorage.getItem(UNLOCKED_KEY) ?? '[]')
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : []
  } catch {
    return []
  }
}

export function isUnlocked(profileId: string): boolean {
  return unlockedIds().includes(profileId)
}

export function markUnlocked(profileId: string): void {
  try {
    sessionStorage.setItem(UNLOCKED_KEY, JSON.stringify([...new Set([...unlockedIds(), profileId])]))
  } catch {
    // no session storage: the PIN is just asked for again next time
  }
}

export function markLocked(profileId: string): void {
  try {
    sessionStorage.setItem(UNLOCKED_KEY, JSON.stringify(unlockedIds().filter((id) => id !== profileId)))
  } catch {
    // ignore
  }
}

// Locks every profile again. Called whenever you leave a profile (back to the
// "Who's training?" screen) or sign out, so picking a PIN-protected profile
// again always asks for its PIN.
export function lockAll(): void {
  try {
    sessionStorage.removeItem(UNLOCKED_KEY)
  } catch {
    // ignore
  }
}

// A profile needs its PIN typed if it has one and hasn't been opened this session.
export function needsPin(profile: Profile): boolean {
  return !!profile.pinHash && !isUnlocked(profile.id)
}

// Slow down guessing: after 5 wrong tries, wait 30 seconds.
const MAX_TRIES = 5
const LOCKOUT_MS = 30_000
const failures = new Map<string, { count: number; until: number }>()

// Seconds left to wait before another try, or 0 if you can try now.
export function secondsUntilRetry(profileId: string, now = Date.now()): number {
  const f = failures.get(profileId)
  return f && f.until > now ? Math.ceil((f.until - now) / 1000) : 0
}

export function recordFailure(profileId: string, now = Date.now()): void {
  const f = failures.get(profileId) ?? { count: 0, until: 0 }
  f.count += 1
  if (f.count >= MAX_TRIES) {
    f.count = 0
    f.until = now + LOCKOUT_MS
  }
  failures.set(profileId, f)
}

export function recordSuccess(profileId: string): void {
  failures.delete(profileId)
}
