import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('server-only', () => ({}))
const rpc = vi.fn()
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: () => ({ rpc }) }))
const { RESERVATION_HOURS, heldUntil, releaseExpiredReservations } = await import('@/lib/orders/reservations')

beforeEach(() => { vi.useFakeTimers(); rpc.mockReset(); vi.spyOn(console, 'error').mockImplementation(() => {}) })

describe('reservation time limit', () => {
  it('holds for 24 hours, shown in India time', () => {
    expect(RESERVATION_HOURS).toBe(24)
    expect(heldUntil('2026-12-16T04:10:00Z')).toMatch(/^17 Dec(,| at) 9:40\s?am$/i)
  })
  it('never shows "Invalid Date" when the request time is missing or broken', () => {
    for (const bad of ['', 'not a date', '2026-13-45T99:00:00Z']) {
      expect(heldUntil(bad)).toBe('24 hours from the request')
    }
  })
  it('asks the database to release holds older than the limit, at most once a minute', async () => {
    rpc.mockResolvedValue({ data: 1, error: null })
    vi.setSystemTime(10 * 60_000)
    await releaseExpiredReservations()
    await releaseExpiredReservations()
    expect(rpc).toHaveBeenCalledTimes(1)
    expect(rpc).toHaveBeenCalledWith('release_expired_reservations', { p_hours: 24 })
    vi.setSystemTime(11 * 60_000 + 1)
    await releaseExpiredReservations()
    expect(rpc).toHaveBeenCalledTimes(2)
  })
  it('never breaks the page when the database fails', async () => {
    rpc.mockResolvedValue({ data: null, error: { message: 'down' } })
    vi.setSystemTime(20 * 60_000)
    await expect(releaseExpiredReservations()).resolves.toBeUndefined()
    rpc.mockRejectedValue(new Error('no network'))
    vi.setSystemTime(22 * 60_000)
    await expect(releaseExpiredReservations()).resolves.toBeUndefined()
  })
  it('runs straight away when forced, as reserving does', async () => {
    rpc.mockResolvedValue({ data: 0, error: null })
    vi.setSystemTime(30 * 60_000)
    await releaseExpiredReservations()
    await releaseExpiredReservations({ force: true })
    expect(rpc).toHaveBeenCalledTimes(2)
  })
})
