import { describe, expect, it } from 'vitest'
import { describeProviderError, describeResetError, interpretSignUp } from './auth.ts'

describe('interpretSignUp', () => {
  it('signed in straight away when no email confirmation is needed', () => {
    expect(interpretSignUp(null, true, 1).kind).toBe('signed-in')
  })
  it('asks to confirm by email when there is no session yet', () => {
    const r = interpretSignUp(null, false, 1)
    expect(r.kind).toBe('confirm')
    expect(r.message).toMatch(/email/i)
  })
  it('says the email is taken, whichever way Supabase reports it', () => {
    expect(interpretSignUp('User already registered', false, undefined).message).toMatch(/already has an account/)
    expect(interpretSignUp(null, false, 0).message).toMatch(/already has an account/)
  })
  it('explains when sign-ups are switched off or rate limited', () => {
    expect(interpretSignUp('Signups not allowed for this instance', false, undefined).message).toMatch(/turned off/)
    expect(interpretSignUp('email rate limit exceeded', false, undefined).message).toMatch(/wait/)
  })
})

describe('describeResetError', () => {
  it('explains rate limiting in plain words', () => {
    expect(describeResetError('email rate limit exceeded')).toMatch(/wait a few minutes/)
    expect(describeResetError('For security purposes, you can only request this after 52 seconds.')).toMatch(/wait/)
  })
  it('explains a lost connection', () => {
    expect(describeResetError('Failed to fetch')).toMatch(/connection/)
  })
})

describe('describeProviderError', () => {
  it('says plainly when Google sign-in is not switched on in Supabase', () => {
    expect(describeProviderError('google', 'Unsupported provider: provider is not enabled')).toMatch(
      /Google sign-in is not turned on/,
    )
  })
  it('names Facebook when Facebook sign-in is not switched on', () => {
    expect(describeProviderError('facebook', 'Unsupported provider: provider is not enabled')).toMatch(
      /Facebook sign-in is not turned on/,
    )
  })
  it('explains a lost connection', () => {
    expect(describeProviderError('facebook', 'Failed to fetch')).toMatch(/connection/)
  })
})