// Login and signup pages show only these, picked by a key in the link, so a crafted link cannot put its own words on the page.
export const MESSAGES = {
  bad_login: 'Email or password is incorrect.',
  demo_off: 'Demo sign-in is not available.',
  password_length: 'Password must be 8 to 72 characters.',
  weak_password: 'Choose a stronger password.',
  bad_email: 'Enter a valid email address.',
  bad_name: 'Enter your full name (up to 200 characters).',
  bad_business: 'Business name must be up to 200 characters.',
  user_exists: 'An account with this email already exists. Log in instead.',
  too_many: 'Too many attempts. Wait a few minutes and try again.',
  signup_failed: 'The account could not be created. Check your details and try again.',
  setup_incomplete: 'Account setup incomplete. Please sign up again.',
  check_email: 'Check your email to confirm your account, then log in.',
  confirm_first: 'Confirm your email first: open the link we sent you, then log in.',
  code_sent: 'If that email has an account, a login code is on its way. It works once, for one hour.',
  bad_code: 'That code is wrong or has expired. Check the latest email, or ask for a new code.',
} as const

export type MessageKey = keyof typeof MESSAGES

/** The message for a key from the link, or nothing for anything unknown. */
export function message(key: unknown): string | undefined {
  return typeof key === 'string' && Object.hasOwn(MESSAGES, key) ? MESSAGES[key as MessageKey] : undefined
}

/** Signup failure key for a Supabase auth error code. */
export function signupErrorKey(code: string | undefined): MessageKey {
  if (code === 'user_already_exists' || code === 'email_exists') return 'user_exists'
  if (code === 'weak_password') return 'weak_password'
  if (code === 'email_address_invalid') return 'bad_email'
  if (code === 'over_email_send_rate_limit' || code === 'over_request_rate_limit') return 'too_many'
  return 'signup_failed'
}

/** Login failure key for a Supabase auth error code: wrong details unless Supabase says otherwise. */
export function loginErrorKey(code: string | undefined): MessageKey {
  if (code === 'email_not_confirmed') return 'confirm_first'
  if (code === 'over_request_rate_limit') return 'too_many'
  return 'bad_login'
}
