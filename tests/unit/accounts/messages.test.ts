import { describe, expect, it } from 'vitest'
import { MESSAGES, loginErrorKey, message, signupErrorKey } from '../../../src/lib/accounts/messages'

describe('message', () => {
  it('shows known messages by key', () => {
    expect(message('bad_login')).toBe(MESSAGES.bad_login)
    expect(message('check_email')).toBe(MESSAGES.check_email)
  })
  it('shows nothing for text or keys it does not know', () => {
    for (const v of ['Your account is locked, call 555', 'toString', '__proto__', '', undefined, ['bad_login']]) expect(message(v)).toBeUndefined()
  })
})

describe('signupErrorKey', () => {
  it('maps Supabase codes and falls back to a general message', () => {
    expect(signupErrorKey('user_already_exists')).toBe('user_exists')
    expect(signupErrorKey('weak_password')).toBe('weak_password')
    expect(signupErrorKey('something_new')).toBe('signup_failed')
    expect(signupErrorKey(undefined)).toBe('signup_failed')
  })
})

describe('loginErrorKey', () => {
  it('tells an unconfirmed or rate-limited sign-in apart from a wrong password', () => {
    expect(loginErrorKey('email_not_confirmed')).toBe('confirm_first')
    expect(loginErrorKey('over_request_rate_limit')).toBe('too_many')
    expect(loginErrorKey('invalid_credentials')).toBe('bad_login')
    expect(loginErrorKey(undefined)).toBe('bad_login')
  })
})
