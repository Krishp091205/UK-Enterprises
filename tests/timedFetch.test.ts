import { afterEach, describe, expect, it, vi } from 'vitest'
import { timedFetch } from '@/lib/supabase/timedFetch'

afterEach(() => vi.unstubAllGlobals())

// A fetch that never answers, but stops when its signal aborts, like a stalled database.
const stalled = (_: unknown, init?: RequestInit) => new Promise<Response>((_, reject) => init?.signal?.addEventListener('abort', () => reject(init.signal!.reason)))

describe('timedFetch', () => {
  it('gives up on a stalled call after 10 seconds', async () => {
    // Node's own timeout timer isn't faked by vitest, so stand in for it and fire it by hand.
    const timer = new AbortController()
    const spy = vi.spyOn(AbortSignal, 'timeout').mockReturnValue(timer.signal)
    vi.stubGlobal('fetch', vi.fn(stalled))
    const call = timedFetch('http://db.invalid/rest')
    expect(spy).toHaveBeenCalledWith(10_000)
    timer.abort(new Error('timed out'))
    await expect(call).rejects.toThrow('timed out')
    spy.mockRestore()
  })
  it('still stops when the caller aborts first', async () => {
    vi.stubGlobal('fetch', vi.fn(stalled))
    const c = new AbortController()
    const call = timedFetch('http://db.invalid/rest', { signal: c.signal })
    c.abort(new Error('caller stopped'))
    await expect(call).rejects.toThrow('caller stopped')
  })
})
