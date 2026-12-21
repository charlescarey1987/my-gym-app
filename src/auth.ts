// Who is signed in to the household account. The app draws synchronously, so we
// load the session once at start-up, remember it here, and redraw on changes.

import { supabase, syncConfigured } from './supabase.ts'

export type AuthState = 'loading' | 'signed-out' | 'signed-in'

let state: AuthState = syncConfigured ? 'loading' : 'signed-in' // not configured: local-only mode
let email: string | null = null

export function getAuthState(): AuthState {
  return state
}

export function getSignedInEmail(): string | null {
  return email
}

// Load the saved session (works offline: it is read from this device) and keep
// watching for sign-in / sign-out. `onChange` redraws the app.
export function initAuth(onChange: () => void): void {
  if (!supabase) return
  supabase.auth.onAuthStateChange((_event, session) => {
    const nextState: AuthState = session ? 'signed-in' : 'signed-out'
    const nextEmail = session?.user.email ?? null
    // Routine events (like a token refresh) change nothing visible: don't redraw.
    if (nextState === state && nextEmail === email) return
    state = nextState
    email = nextEmail
    onChange()
  })
}

// Returns an error message to show, or null on success.
export async function signIn(emailAddress: string, password: string): Promise<string | null> {
  if (!supabase) return 'Online sync is not set up.'
  const { error } = await supabase.auth.signInWithPassword({ email: emailAddress.trim(), password })
  return error ? friendlyAuthError(error.message) : null
}

export async function signOut(): Promise<void> {
  await supabase?.auth.signOut()
}

function friendlyAuthError(message: string): string {
  if (/invalid login/i.test(message)) return 'That email or password is not right.'
  if (/fetch|network/i.test(message)) return "Can't reach the server. Check your connection."
  return message
}
