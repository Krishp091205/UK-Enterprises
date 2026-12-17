// Logging in with a one-time code from an email: which kinds of code there are and where each one lands.

export const CODE_KINDS = ['email', 'invite', 'signup', 'recovery'] as const
export type CodeKind = (typeof CODE_KINDS)[number]

/** The kind named in a link, or "email" (a plain login code) for anything else. */
export function codeKind(v: unknown): CodeKind {
  return typeof v === 'string' && (CODE_KINDS as readonly string[]).includes(v) ? (v as CodeKind) : 'email'
}

/** Codes are digits only; spaces and dashes people type or paste are dropped. Null when it can't be a code. */
export function cleanCode(v: unknown): string | null {
  const s = String(v ?? '').replace(/[\s-]/g, '')
  return /^\d{6,10}$/.test(s) ? s : null
}

/** Invites and password resets still need a password chosen; other codes go straight to the account. */
export const needsPassword = (k: CodeKind) => k === 'invite' || k === 'recovery'
