import { describe, expect, it } from 'vitest'
import { homeFor } from '../../../src/lib/accounts/auth'

describe('homeFor', () => {
  it('sends admin to /admin', () => {
    expect(homeFor({ role: 'admin', status: 'approved' })).toBe('/admin')
  })
  it('sends approved seller to /seller', () => {
    expect(homeFor({ role: 'seller', status: 'approved' })).toBe('/seller')
  })
  it('sends pending seller to /pending', () => {
    expect(homeFor({ role: 'seller', status: 'pending' })).toBe('/pending')
  })
  it('sends buyers to /catalogue', () => {
    expect(homeFor({ role: 'buyer', status: 'approved' })).toBe('/catalogue')
  })
  it('sends any non-approved profile to /pending', () => {
    expect(homeFor({ role: 'buyer', status: 'pending' })).toBe('/pending')
    expect(homeFor({ role: 'seller', status: 'rejected' })).toBe('/pending')
  })
  it('sends approved admin to /admin', () => {
    expect(homeFor({ role: 'admin', status: 'approved' })).toBe('/admin')
  })
})
