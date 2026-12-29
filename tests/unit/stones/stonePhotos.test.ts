import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { shownPhotos } from '@/lib/stones/photos'

// A storage fault leaves some or all photos unsigned; the stone page must then show the placeholder, not an empty column.
const urls = new Map([['s/a.jpg', 'https://x/a'], ['s/b.jpg', 'https://x/b']])

describe('photos on the stone page', () => {
  it('keeps the signed photos in the seller\'s order', () => {
    expect(shownPhotos(['s/b.jpg', 's/a.jpg'], urls)).toEqual([{ path: 's/b.jpg', url: 'https://x/b' }, { path: 's/a.jpg', url: 'https://x/a' }])
  })
  it('leaves out photos that could not be signed', () => {
    expect(shownPhotos(['s/a.jpg', 's/missing.jpg'], urls)).toEqual([{ path: 's/a.jpg', url: 'https://x/a' }])
    expect(shownPhotos(['s/a.jpg'], new Map())).toEqual([])
  })
  it('shows a photo listed twice once, and copes with no list', () => {
    expect(shownPhotos(['s/a.jpg', 's/a.jpg'], urls)).toHaveLength(1)
    expect(shownPhotos(null, urls)).toEqual([])
  })
  it('the stone page shows the placeholder when no photo is left', () => {
    const page = readFileSync('src/app/stone/[id]/page.tsx', 'utf8')
    expect(page).toMatch(/shown\.length === 0 \? \(\s*<Placeholder/)
  })
})
