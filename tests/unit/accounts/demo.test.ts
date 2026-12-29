import { afterEach, describe, expect, it, vi } from 'vitest'
import { demoEnabled } from '@/lib/accounts/demo'

afterEach(() => vi.unstubAllEnvs())

describe('demoEnabled', () => {
  it('is on only when DEMO_MODE is true and not on Vercel production', () => {
    vi.stubEnv('NEXT_PUBLIC_DEMO_MODE', 'true')
    vi.stubEnv('VERCEL_ENV', '')
    expect(demoEnabled()).toBe(true)
    vi.stubEnv('VERCEL_ENV', 'preview')
    expect(demoEnabled()).toBe(true)
    vi.stubEnv('VERCEL_ENV', 'production')
    expect(demoEnabled()).toBe(false)
    vi.stubEnv('VERCEL_ENV', '')
    vi.stubEnv('NEXT_PUBLIC_DEMO_MODE', 'false')
    expect(demoEnabled()).toBe(false)
  })
})
