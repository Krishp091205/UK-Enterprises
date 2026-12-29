import { beforeEach, describe, expect, it, vi } from 'vitest'

// Saved stones (21 Dec): the buyer's own list; the database (migration 0022) checks owner, visibility and the cap.
const calls: [string, unknown[]][] = []
let result: { error: { code?: string; message: string } | null } = { error: null }
const q: Record<string, unknown> = {}
for (const m of ['delete', 'eq']) q[m] = (...a: unknown[]) => { calls.push([m, a]); return q }
q.insert = async (...a: unknown[]) => { calls.push(['insert', a]); return result }
q.then = (ok: (v: unknown) => unknown) => ok(result)
const db = { from: (t: string) => { calls.push(['from', [t]]); return q } }
vi.mock('next/cache', () => ({ revalidatePath: () => {} }))
vi.mock('@/lib/accounts/auth', () => ({ requireRole: async () => ({ id: 'b1', role: 'buyer', status: 'approved' }) }))
vi.mock('@/lib/orders/reservations', () => ({ releaseExpiredReservations: async () => {} }))
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => db }))
const { saveStone } = await import('@/app/stone/[id]/actions')
const { MAX_SAVED } = await import('@/lib/stones/savedStones')
const ID = '11111111-1111-4111-8111-111111111111'

beforeEach(() => { calls.length = 0; result = { error: null } })

describe('saveStone', () => {
  it('saves for the signed-in buyer only, whatever else is sent', async () => {
    expect(await saveStone(ID, true)).toEqual({ ok: true })
    expect(calls).toContainEqual(['insert', [{ buyer_id: 'b1', stone_id: ID }]])
  })
  it('unsaves only from the buyer’s own list', async () => {
    expect(await saveStone(ID, false)).toEqual({ ok: true })
    expect(calls).toContainEqual(['eq', ['buyer_id', 'b1']])
    expect(calls).toContainEqual(['eq', ['stone_id', ID]])
  })
  it('refuses a bad id or a save value that is not true or false, without asking the database', async () => {
    for (const [id, save] of [['nope', true], [`${ID}x`, true], [ID, 'yes'], [{ toString: () => ID }, true], [ID, 1]] as const) {
      expect(await saveStone(id as never, save as never)).toEqual({ error: 'Invalid request.' })
    }
    expect(calls).toHaveLength(0)
  })
  it('saving twice counts as saved', async () => {
    result = { error: { code: '23505', message: 'duplicate key' } }
    expect(await saveStone(ID, true)).toEqual({ ok: true })
  })
  it('explains the cap and a stone that is no longer open to this buyer', async () => {
    result = { error: { code: 'P0001', message: 'saved stones limit reached' } }
    expect(await saveStone(ID, true)).toEqual({ error: expect.stringContaining(String(MAX_SAVED)) })
    result = { error: { code: '42501', message: 'new row violates row-level security policy' } }
    expect(await saveStone(ID, true)).toEqual({ error: 'This stone can no longer be saved.' })
  })
})
