import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

// Server actions can be called directly, not only from their page, so each one must check the role itself.
// Files whose actions are meant for signed-out or not-yet-approved people are listed here on purpose.
const OPEN = new Set(['src/app/auth/actions.ts', 'src/app/apply/actions.ts', 'src/app/set-password/actions.ts', 'src/app/login/code/actions.ts'])

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n)
    return statSync(p).isDirectory() ? files(p) : /\.tsx?$/.test(n) ? [p] : []
  })
}

const actionFiles = files('src').filter((f) => /^['"]use server['"]/m.test(readFileSync(f, 'utf8')))

describe('server actions check the role', () => {
  it('finds the action files', () => {
    expect(actionFiles.length).toBeGreaterThan(3)
  })
  for (const f of actionFiles.filter((f) => !OPEN.has(f.replace(/\\/g, '/')))) {
    it(`${f}: every exported action calls requireRole first`, () => {
      const src = readFileSync(f, 'utf8')
      const parts = src.split(/^export async function /m).slice(1)
      expect(parts.length).toBeGreaterThan(0)
      for (const body of parts) {
        const name = body.slice(0, body.indexOf('('))
        const firstLines = body.split('\n').slice(1, 3).join('\n')
        expect(firstLines, name).toMatch(/await requireRole\(/)
      }
    })
  }
})

// Added 19 Dec after the test-the-tests check: letting a second role into an admin action, or dropping the forced
// release before reserving, went unnoticed before.
const ROLE_FOR: [RegExp, string][] = [[/^src\/app\/admin\//, 'admin'], [/^src\/app\/seller\//, 'seller'], [/^src\/app\/(stone|pay)\//, 'buyer']]

describe('server actions ask for the right role', () => {
  for (const f of actionFiles.map((f) => f.replace(/\\/g, '/')).filter((f) => !OPEN.has(f))) {
    it(`${f}: every requireRole call names only the role for this part of the site`, () => {
      const role = ROLE_FOR.find(([re]) => re.test(f))?.[1]
      expect(role, `no role listed for ${f}`).toBeDefined()
      const calls = [...readFileSync(f, 'utf8').matchAll(/requireRole\(([^)]*)\)/g)].map((m) => m[1].split(',')[0].trim())
      expect(calls.length).toBeGreaterThan(0)
      for (const c of calls) expect(c).toBe(`'${role}'`)
    })
  }
  it('reserving releases expired holds first, without waiting for the once-a-minute limit', () => {
    const src = readFileSync('src/app/stone/[id]/actions.ts', 'utf8')
    const reserve = src.slice(src.indexOf('export async function reserve('))
    expect(reserve).toMatch(/await releaseExpiredReservations\(\{ force: true \}\)[\s\S]*reserve_stone/)
  })
})

