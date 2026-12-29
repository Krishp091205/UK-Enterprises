import { describe, expect, it } from 'vitest'
import { activeFilters, applyFilters, filterParams, searchFilter, type FilterQuery } from '@/lib/stones/catalogueQuery'
import { parseFilters, searchText } from '@/lib/stones/stones'

const p = (s: string) => parseFilters(new URLSearchParams(s))

/** Records every filter call instead of talking to a database. */
class Recorder implements FilterQuery<Recorder> {
  calls: [string, string, unknown][] = []
  eq(c: string, v: string | number | boolean) { this.calls.push(['eq', c, v]); return this }
  gte(c: string, v: number) { this.calls.push(['gte', c, v]); return this }
  lte(c: string, v: number) { this.calls.push(['lte', c, v]); return this }
  or(f: string) { this.calls.push(['or', '', f]); return this }
}
const run = (s: string) => applyFilters(new Recorder(), p(s)).calls

describe('search text', () => {
  it('keeps letters and digits, as words', () => {
    expect(searchText('  Blue   Sapphire ')).toBe('Blue Sapphire')
    expect(searchText('ruby, 2ct (oval)')).toBe('ruby 2ct oval')
    expect(searchText('नीलम')).toBe('नीलम')
  })
  it('drops every character that means something in a database filter', () => {
    for (const bad of ['a,title.eq.x', 'x)or(y', '%_*', '"x"', "o'neil", 'a\\b', 'a:b', 'a.b'])
      expect(searchText(bad) ?? '').toMatch(/^[\p{L}\p{M}\p{N} ]*$/u)
  })
  it('is empty for blank or symbol-only text', () => {
    for (const v of [null, '', '   ', '%%%', '()*,']) expect(searchText(v)).toBeUndefined()
  })
  it('keeps at most 5 words and 60 characters', () => {
    expect(searchText('a b c d e f g')).toBe('a b c d e')
    expect(searchText('x'.repeat(500))!.length).toBe(60)
  })
})

describe('new catalogue filters', () => {
  it('reads search, certificate, lab, availability and seller', () => {
    expect(p('q=blue+sapphire&certified=1&lab=GIA&available=1&seller=collection')).toEqual({
      sort: 'newest', q: 'blue sapphire', certified: true, lab: 'GIA', available: true, seller: 'collection',
    })
  })
  it('drops unknown labs, sellers and yes-values', () => {
    expect(p('lab=FAKE&seller=anyone&certified=maybe&available=0&q=')).toEqual({ sort: 'newest' })
    expect(p('lab=gia')).toEqual({ sort: 'newest' })
  })
})

describe('applyFilters', () => {
  it('adds nothing when no filter is set', () => {
    expect(run('')).toEqual([])
  })
  it('sends each filter to the right column of listed_stones', () => {
    expect(run('category=gem&nature=natural&clarity=VS1&minCarat=1&maxCarat=2&minPrice=0&maxPrice=9&certified=1&lab=IGI&available=1&seller=verified')).toEqual([
      ['eq', 'category', 'gem'], ['eq', 'nature', 'natural'], ['eq', 'clarity', 'VS1'],
      ['gte', 'carat', 1], ['lte', 'carat', 2], ['gte', 'price_inr', 0], ['lte', 'price_inr', 9],
      ['eq', 'has_certificate', true], ['eq', 'cert_lab', 'IGI'], ['eq', 'status', 'verified'],
      ['eq', 'seller_label', 'Verified seller'],
    ])
  })
  it('matches the collection by the label the view computes', () => {
    expect(run('seller=collection')).toEqual([['eq', 'seller_label', 'UK Enterprises Collection']])
  })
  it('searches title, colour and cut for one word', () => {
    expect(run('q=ruby')).toEqual([['or', '', 'title.ilike.*ruby*,colour.ilike.*ruby*,cut.ilike.*ruby*']])
  })
  it('needs every word to match somewhere', () => {
    expect(searchFilter('blue oval')).toBe(
      'and(or(title.ilike.*blue*,colour.ilike.*blue*,cut.ilike.*blue*),or(title.ilike.*oval*,colour.ilike.*oval*,cut.ilike.*oval*))',
    )
  })
  it('never puts filter syntax from a link into the search filter', () => {
    const f = searchFilter(p('q=' + encodeURIComponent('x*,status.eq.draft),or(id.neq.0')).q)!
    expect(f).not.toMatch(/status\.eq|neq|draft\)/)
    expect(f.match(/\./g)!.length).toBe(f.match(/ilike/g)!.length * 2)
  })
})

describe('filters in use', () => {
  it('lists each filter with a link that removes only it', () => {
    const a = activeFilters(p('q=ruby&lab=GIA&available=1&sort=price_asc'))
    expect(a.map((x) => x.label)).toEqual(['“ruby”', 'GIA', 'Available now'])
    expect(a.find((x) => x.key === 'lab')!.href).toBe('/catalogue?sort=price_asc&q=ruby&available=1')
  })
  it('links to the plain catalogue when the last filter is removed', () => {
    expect(activeFilters(p('certified=1'))).toEqual([{ key: 'certified', label: 'Certified', href: '/catalogue' }])
  })
  it('does not list the sort order', () => {
    expect(activeFilters(p('sort=carat_desc'))).toEqual([])
    expect(filterParams(p('sort=newest')).toString()).toBe('')
  })
  it('turns the filters back into the same link values', () => {
    const s = 'sort=price_desc&q=blue+oval&minCarat=0&certified=1&seller=verified'
    expect(p(filterParams(p(s)).toString())).toEqual(p(s))
  })
})

describe('filter links round trip', () => {
  const all = 'q=blue+sapphire&category=gem&nature=natural&clarity=VS1&minCarat=0.5&maxCarat=2&minPrice=0&maxPrice=900000&certified=1&lab=GIA&available=1&seller=collection&sort=price_asc'
  it('reading the filters back from their own link gives the same filters', () => {
    const f = p(all)
    expect(parseFilters(filterParams(f))).toEqual(f)
    expect(parseFilters(filterParams(p('')))).toEqual(p(''))
  })
  it('each "remove" tag drops only its own filter and keeps the rest and the sort', () => {
    const f = p(all)
    const tags = activeFilters(f)
    expect(tags.map((t) => t.key).sort()).toEqual(Object.keys(f).filter((k) => k !== 'sort').sort())
    for (const t of tags) {
      const after = parseFilters(new URLSearchParams(t.href.split('?')[1] ?? ''))
      const want: Record<string, unknown> = { ...f }
      delete want[t.key]
      expect(after).toEqual(want)
      expect(t.href).not.toContain('page=')
    }
  })
  it('a junk page number or unknown link value never reaches the filters', () => {
    expect(p('page=-1&foo=bar&__proto__=x&constructor=y')).toEqual({ sort: 'newest' })
  })
})
