const LIMIT_MS = 10_000

/** fetch for server-side Supabase clients: gives up after 10 s, since a stalled database otherwise held each page about 60 s. */
export const timedFetch: typeof fetch = (input, init) => {
  const limit = AbortSignal.timeout(LIMIT_MS)
  return fetch(input, { ...init, signal: init?.signal ? AbortSignal.any([init.signal, limit]) : limit })
}
