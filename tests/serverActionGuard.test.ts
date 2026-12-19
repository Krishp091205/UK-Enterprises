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
