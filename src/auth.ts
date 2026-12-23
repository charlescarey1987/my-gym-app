// Who is signed in to the household account. The app draws synchronously, so we
// load the session once at start-up, remember it here, and redraw on changes.

import { supabase, syncConfigured } from './supabase.ts'

export type AuthState = 'loading' | 'signed-out' | 'signed-in'

let state: AuthState = syncConfigured ? 'loading' : 'signed-in' // not configured: local-only mode
let email: string | null = null
let userId: string | null = null
let accountName: string | null = null
let signedInAt = 0
// True after someone follows a "reset your password" email link: they are let in
// only to choose a new password (see the set-new-password screen).
let recovering = false
let notifyChange: () => void = () => {}

export function isRecovering(): boolean {
  return recovering
}

export function getAuthState(): AuthState {
  return state
}

export function getSignedInEmail(): string | null {
  return email
}

export function getSignedInUserId(): string | null {
  return userId
}

// The person's name from Google or Facebook; null for email accounts.
export function getAccountName(): string | null {
  return accountName
}

// When this visit's sign-in was noticed (milliseconds), to tell whether a sync
// has finished since then.
export function getSignedInAt(): number {
  return signedInAt
}

// Load the saved session (works offline: it is read from this device) and keep
// watching for sign-in / sign-out. `onChange` redraws the app.
export function initAuth(onChange: () => void): void {
  if (!supabase) return
  notifyChange = onChange
  supabase.auth.onAuthStateChange((event, session) => {
    const wasRecovering = recovering
    if (event === 'PASSWORD_RECOVERY') recovering = true
    if (event === 'SIGNED_OUT') recovering = false
    const nextState: AuthState = session ? 'signed-in' : 'signed-out'
    const nextEmail = session?.user.email ?? null
    // Routine events (like a token refresh) change nothing visible: don't redraw.
    if (nextState === state && nextEmail === email && recovering === wasRecovering) return
    if (nextState === 'signed-in' && state !== 'signed-in') signedInAt = Date.now()
    state = nextState
    userId = session?.user.id ?? null
    const name: unknown = session?.user.user_metadata.full_name ?? session?.user.user_metadata.name
    accountName = typeof name === 'string' ? name : null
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

export type SocialProvider = 'google' | 'facebook'

const PROVIDER_NAMES: Record<SocialProvider, string> = { google: 'Google', facebook: 'Facebook' }

// Sends the person to Google or Facebook to sign in, then back to this app, where
// the new session is picked up from the address bar. Signing in for the first
// time creates the family account; an email address that already has an account
// here joins that same account. Returns an error message, or null while the
// browser moves on.
export async function signInWithProvider(provider: SocialProvider): Promise<string | null> {
  if (!supabase) return 'Online sync is not set up.'
  const { error } = await supabase.auth.signInWithOAuth({
    provider,
    options: { redirectTo: appAddress() },
  })
  return error ? describeProviderError(provider, error.message) : null
}

export function describeProviderError(provider: SocialProvider, message: string): string {
  if (/provider is not enabled|unsupported provider/i.test(message)) {
    return `${PROVIDER_NAMES[provider]} sign-in is not turned on for this app yet.`
  }
  return friendlyAuthError(message)
}

export const MIN_PASSWORD_LENGTH = 8

// Turns what Supabase answered to a sign-up into something to show the person.
// 'signed-in' means they are in already; the app notices the new session itself.
export function interpretSignUp(
  errorMessage: string | null,
  hasSession: boolean,
  identityCount: number | undefined,
): { kind: 'signed-in' | 'confirm' | 'error'; message: string | null } {
  if (errorMessage) {
    if (/already registered|already exists/i.test(errorMessage)) {
      return { kind: 'error', message: 'That email already has an account. Try signing in instead.' }
    }
    if (/signups? (are )?(not allowed|disabled)/i.test(errorMessage)) {
      return { kind: 'error', message: 'Creating new accounts is turned off for this app.' }
    }
    if (/rate limit/i.test(errorMessage)) {
      return { kind: 'error', message: 'Too many attempts just now. Please wait a few minutes and try again.' }
    }
    return { kind: 'error', message: friendlyAuthError(errorMessage) }
  }
  if (hasSession) return { kind: 'signed-in', message: null }
  // With email confirmation on, an email that already has an account comes back
  // as a user with no identities (so the app can't be used to find who is registered).
  if (identityCount === 0) {
    return { kind: 'error', message: 'That email already has an account. Try signing in instead.' }
  }
  return { kind: 'confirm', message: 'Account created. Check your email and tap the confirmation link, then sign in here.' }
}

// Creates a new family (household) account. Returns what to show, and whether
// the person is now signed in.
export async function createAccount(
  emailAddress: string,
  password: string,
): Promise<{ kind: 'signed-in' | 'confirm' | 'error'; message: string | null }> {
  if (!supabase) return { kind: 'error', message: 'Online sync is not set up.' }
  const { data, error } = await supabase.auth.signUp({
    email: emailAddress.trim(),
    password,
    // The confirmation link brings the person back to whichever copy of the app
    // they signed up on (GitHub Pages, Netlify or localhost), not just the Site URL.
    options: { emailRedirectTo: appAddress() },
  })
  return interpretSignUp(error?.message ?? null, !!data.session, data.user?.identities?.length)
}

// Where the reset link in the email sends the person: back to this app.
function appAddress(): string {
  return location.origin + import.meta.env.BASE_URL
}

// Turns a reset-request error into something to show. (Supabase says nothing
// about whether the email has an account, so a success always reads the same.)
export function describeResetError(message: string): string {
  if (/rate limit|too many|seconds/i.test(message)) {
    return 'Too many reset emails just now. Please wait a few minutes and try again.'
  }
  return friendlyAuthError(message)
}

// Emails a link to choose a new password. Returns an error message, or null.
export async function requestPasswordReset(emailAddress: string): Promise<string | null> {
  if (!supabase) return 'Online sync is not set up.'
  const { error } = await supabase.auth.resetPasswordForEmail(emailAddress.trim(), { redirectTo: appAddress() })
  return error ? describeResetError(error.message) : null
}

// Saves the new password after the person followed the emailed link.
export async function setNewPassword(password: string): Promise<string | null> {
  if (!supabase) return 'Online sync is not set up.'
  const { error } = await supabase.auth.updateUser({ password })
  if (error) {
    return /different from the old|same as the old/i.test(error.message)
      ? 'Choose a password you have not used before.'
      : friendlyAuthError(error.message)
  }
  recovering = false
  notifyChange()
  return null
}

export async function signOut(): Promise<void> {
  await supabase?.auth.signOut()
}

function friendlyAuthError(message: string): string {
  if (/invalid login/i.test(message)) return 'That email or password is not right.'
  if (/fetch|network/i.test(message)) return "Can't reach the server. Check your connection."
  return message
}
