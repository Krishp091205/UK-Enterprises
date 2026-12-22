type Shape = 'round' | 'cushion' | 'pearl'
type Hue = 'diamond' | 'emerald' | 'sapphire' | 'ruby' | 'pearl'

/** Dark to light facet colours for each stone. */
const RAMP: Record<Hue, string[]> = {
  diamond: ['#5d6b7a', '#8496a6', '#a9bac7', '#cfdce5', '#f3f8fb'],
  emerald: ['#0b4a32', '#12694a', '#1f8d62', '#45b585', '#a4e6c6'],
  sapphire: ['#16286b', '#22409a', '#345fc4', '#6590e2', '#bdd3f8'],
  ruby: ['#5c0d1e', '#87162c', '#b3263e', '#d85467', '#f5b1b8'],
  pearl: ['#8f877c', '#b9b0a3', '#d8d0c4', '#ece6dc', '#fffdf8'],
}

const pt = (r: number, deg: number, squash: number) => {
  const a = (deg * Math.PI) / 180
  // squash > 0 pulls the outline towards a rounded square.
  const k = squash ? 1 / (Math.abs(Math.cos(a)) ** 3.4 + Math.abs(Math.sin(a)) ** 3.4) ** (1 / 3.4) : 1
  return [50 + r * k * Math.cos(a), 50 + r * k * Math.sin(a)]
}
const poly = (p: number[][]) => p.map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`).join(' ')

/** A faceted stone seen from above, drawn from its real facet layout (table, stars, kites, girdle). */
export function Gem({ hue, shape = 'round', className = '', title }: { hue: Hue; shape?: Shape; className?: string; title?: string }) {
  const c = RAMP[hue]
  const a11y = title ? { role: 'img', 'aria-label': title } : { 'aria-hidden': true }
  if (shape === 'pearl') {
    return (
      <svg viewBox="0 0 100 100" className={className} {...a11y}>
        <circle cx="50" cy="50" r="42" fill={c[1]} />
        <circle cx="47" cy="46" r="37" fill={c[2]} />
        <circle cx="43" cy="41" r="27" fill={c[3]} />
        <ellipse cx="37" cy="33" rx="11" ry="8" fill={c[4]} transform="rotate(-35 37 33)" />
        <path d="M22 70a38 38 0 0 0 52 4" fill="none" stroke={c[3]} strokeWidth="2.5" strokeLinecap="round" opacity="0.7" />
      </svg>
    )
  }
  const q = shape === 'cushion' ? 1 : 0
  const [R, M, T] = q ? [38, 30, 21] : [46, 35, 25]
  const facets: { p: number[][]; f: string }[] = []
  // Light comes from the upper left, so shade follows the facet's direction plus a sparkle offset.
  const shade = (deg: number, k: number) => {
    const lit = (Math.cos(((deg - 225) * Math.PI) / 180) + 1) / 2
    return c[Math.max(0, Math.min(4, Math.round(lit * 3 + [0, 1.2, -0.6, 0.7][k % 4])))]
  }
  for (let i = 0; i < 8; i++) {
    const a = i * 45 + 22.5
    facets.push({ p: [pt(R, a, q), pt(M, a + 22.5, q), pt(T, a, q), pt(M, a - 22.5, q)], f: shade(a, i) })
    facets.push({ p: [pt(T, a, q), pt(M, a + 22.5, q), pt(T, a + 45, q)], f: shade(a + 22.5, i + 1) })
    facets.push({ p: [pt(R, a, q), pt(R, a + 11.25, q), pt(R, a + 22.5, q), pt(M, a + 22.5, q)], f: shade(a + 11, i + 2) })
    facets.push({ p: [pt(R, a + 45, q), pt(R, a + 33.75, q), pt(R, a + 22.5, q), pt(M, a + 22.5, q)], f: shade(a + 34, i + 3) })
  }
  const table = Array.from({ length: 8 }, (_, i) => pt(T, i * 45 + 22.5, q))
  return (
    <svg viewBox="0 0 100 100" className={className} {...a11y}>
      <g stroke={c[4]} strokeOpacity="0.35" strokeWidth="0.4" strokeLinejoin="round">
        {facets.map((f, i) => <polygon key={i} points={poly(f.p)} fill={f.f} />)}
        <polygon points={poly(table)} fill={c[2]} />
        {table.map((p, i) => <polygon key={i} points={poly([p, table[(i + 1) % 8], [50, 50]])} fill={shade(i * 45 + 225, i * 3)} fillOpacity="0.65" />)}
      </g>
    </svg>
  )
}
