import { createHmac } from 'node:crypto'
import { describe, expect, it, vi } from 'vitest'
import { handleWebhookCore } from '@/lib/payments/online'

const cfg = { keyId: 'rzp_test_abc123', keySecret: 'secret', webhookSecret: 'whsec' }
const sign = (b: string) => createHmac('sha256', cfg.webhookSecret).update(b).digest('hex')

describe('webhook with odd signed bodies', () => {
  for (const b of ['null', '[]', '5', '"text"', '{}', '{"payload":null}', '{"payload":{"payment_link":null}}',
    '{"event":"payment_link.paid","payload":{"payment_link":{"entity":{"id":"plink_1"}},"payment":null}}']) {
    it(`answers 200 and reads nothing for ${b}`, async () => {
      const svc = vi.fn()
      await expect(handleWebhookCore({ svc, cfg, rawBody: b, signature: sign(b) })).resolves.toBe(200)
      expect(svc).not.toHaveBeenCalled()
    })
  }

  it('accepts the signature in capital hex letters', async () => {
    const b = '{}'
    const svc = vi.fn()
    await expect(handleWebhookCore({ svc, cfg, rawBody: b, signature: sign(b).toUpperCase() })).resolves.toBe(200)
  })
})
