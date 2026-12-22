import type { ReactNode } from 'react'

export type Mode = 'build' | 'stones'

// Isometric projection: x runs down-right, y runs down-left, z runs up. One unit is one floor tile.
const U = 34, CX = 0.866 * U, CY = 0.5 * U
const at = (x: number, y: number, z = 0): [number, number] => [(x - y) * CX, (x + y) * CY - z * U]
const pts = (...p: [number, number, number][]) => p.map((q) => at(...q).map((n) => n.toFixed(1)).join(',')).join(' ')

type Faces = [top: string, left: string, right: string]
function Box({ x, y, z = 0, w, d, h, c }: { x: number; y: number; z?: number; w: number; d: number; h: number; c: Faces }) {
  const t = z + h
  return (
    <>
      <polygon points={pts([x, y + d, z], [x + w, y + d, z], [x + w, y + d, t], [x, y + d, t])} fill={c[1]} />
      <polygon points={pts([x + w, y, z], [x + w, y + d, z], [x + w, y + d, t], [x + w, y, t])} fill={c[2]} />
      <polygon points={pts([x, y, t], [x + w, y, t], [x + w, y + d, t], [x, y + d, t])} fill={c[0]} />
    </>
  )
}
/** Flat drawing space on a surface facing the viewer's left (y is fixed) or right (x is fixed). */
function Face({ x, y, z, side, children }: { x: number; y: number; z: number; side: 'left' | 'right'; children: ReactNode }) {
  const [px, py] = at(x, y, z)
  const m = side === 'left' ? [0.866, 0.5, 0, 1] : [-0.866, 0.5, 0, 1]
  return <g transform={`matrix(${m.join(' ')} ${px.toFixed(1)} ${py.toFixed(1)})`}>{children}</g>
}

const WOOD: Faces = ['#a8763f', '#7d5429', '#66431f']
const STEEL: Faces = ['#5b6268', '#434a50', '#343a3f']
const WHITE: Faces = ['#f3ede0', '#d6cdbb', '#bcb19c']

function Agent({ x, y, coat, hair, delay }: { x: number; y: number; coat: [string, string]; hair: string; delay: number }) {
  const [px, py] = at(x, y)
  return (
    <g transform={`translate(${px.toFixed(1)} ${py.toFixed(1)})`}>
      <ellipse cx="0" cy="2" rx="19" ry="9.5" fill="#000" opacity="0.22" />
      <path d="M0-14v14M-9 3 0-1l9 4M-8-3 0-1l8-2" stroke="#2b2a28" strokeWidth="2.6" strokeLinecap="round" fill="none" />
      <path d="M-14-17c0-5 28-5 28 0v3c0 5-28 5-28 0Z" fill="#33413b" />
      <g className="agent-typing" style={{ animationDelay: `${delay}s` }}>
        <path d="M-11-42c-2 9-2 18-1 25 6 4 18 4 24 0 1-7 1-16-1-25-3-6-19-6-22 0Z" fill={coat[0]} />
        <path d="M3-46c4 0 7 1 8 4 2 9 2 18 1 25-3 2-6 3-9 3 2-10 2-22 0-32Z" fill={coat[1]} />
        <path d="M9-41c7 2 10 6 13 0l3-5" stroke={coat[1]} strokeWidth="6.5" strokeLinecap="round" fill="none" />
        <path d="M-10-41c-5 5-4 9 4 11" stroke={coat[0]} strokeWidth="6.5" strokeLinecap="round" fill="none" />
        <circle cx="26" cy="-48" r="3.2" fill="#c98f68" />
        <rect x="-3.5" y="-52" width="7" height="8" fill="#b57c57" />
        <circle cx="1" cy="-58" r="9.5" fill="#c98f68" />
        <path d="M-9.500-57c-1-15 19-17 20-3 0 4-3 6-6 7-6 1-12 1-14-4Z" fill={hair} />
        <path d="M-7-63C-4-72 9-71 10-61" stroke="#1d1c1a" strokeWidth="1.8" fill="none" />
        <rect x="8" y="-62" width="4" height="7" rx="2" fill="#c9a24b" />
      </g>
    </g>
  )
}

function Screen({ x, y, kind }: { x: number; y: number; kind: number }) {
  return (
    <>
      <Box x={x + 0.55} y={y + 0.2} z={1.32} w={0.3} d={0.2} h={0.25} c={STEEL} />
      <Box x={x} y={y + 0.22} z={1.5} w={1.4} d={0.1} h={0.95} c={['#34383b', '#17181a', '#101112']} />
      <Face x={x} y={y + 0.32} z={2.45} side="left">
        <rect x="2" y="2" width="43.500" height="28" fill="#0d1412" />
        {kind === 0 && [0, 1, 2].map((i) => <g key={i}><rect x={5 + i * 13.5} y="6" width="11" height="13" fill={['#345fc4', '#1f8d62', '#b3263e'][i]} /><rect x={5 + i * 13.5} y="22" width="8" height="2" fill="#c9a24b" /></g>)}
        {kind === 1 && <><circle cx="23" cy="11" r="5" fill="#a78be0" /><rect x="11" y="19" width="24" height="3" fill="#cfcabd" /><rect x="11" y="24" width="24" height="3" fill="#c9a24b" /></>}
        {kind === 2 && [9, 15, 12, 20].map((h, i) => <rect key={i} x={7 + i * 9} y={27 - h} width="6" height={h} fill={i === 3 ? '#c9a24b' : '#6f9fe0'} />)}
        {kind === 3 && [0, 1, 2, 3, 4].map((i) => <g key={i}><rect x="6" y={6 + i * 4.6} width="3" height="2" fill="#6fb58a" /><rect x="12" y={6 + i * 4.6} width={[24, 17, 28, 13, 21][i]} height="2" fill="#cfcabd" /></g>)}
      </Face>
      <Box x={x + 0.25} y={y + 0.55} z={1.32} w={0.9} d={0.28} h={0.04} c={['#d9d2c2', '#a39c8c', '#8d8676']} />
    </>
  )
}

function Tool({ x, y, kind }: { x: number; y: number; kind: number }) {
  const [px, py] = at(x + 0.9, y + 0.5, 1.32)
  return (
    <g transform={`translate(${px.toFixed(1)} ${py.toFixed(1)})`}>
      {kind === 0 && ( // microscope
        <g strokeLinecap="round" fill="none">
          <ellipse cx="0" cy="0" rx="15" ry="7" fill="#22262a" /><path d="M8-1c10-10 8-26-2-32" stroke="#d6cdbb" strokeWidth="5" />
          <path d="M-3-14 8-40" stroke="#22262a" strokeWidth="8" /><path d="m7-39 3-7" stroke="#c9a24b" strokeWidth="6" />
          <path d="M-9-7H6" stroke="#5b6268" strokeWidth="3.500" /><path d="m-6-12 3-3 3 3-3 4Z" fill="#bdd3f8" />
        </g>
      )}
      {kind === 1 && ( // lamp over a loose stone
        <g>
          <path d="m-22-16 9 14h16l9-14Z" fill="#f6dc9a" opacity="0.35" /><ellipse cx="-5" cy="-1" rx="15" ry="7" fill="#f3ede0" />
          <path d="m-11-6 3-4h7l3 4-6.500 7Z" fill="#1f8d62" /><path d="M-8-10h7l3 4h-13Z" fill="#a4e6c6" />
          <path d="M20 0V-26L-5-34" stroke="#22262a" strokeWidth="3" fill="none" /><path d="M-19-22c2-14 26-14 28 0Z" fill="#c9a24b" />
        </g>
      )}
      {kind === 2 && ( // balance
        <g stroke="#c9a24b" fill="none" strokeWidth="2.4" strokeLinecap="round">
          <ellipse cx="0" cy="0" rx="12" ry="5.500" fill="#80601a" stroke="none" /><path d="M0 0v-38M-22-34 22-38" />
          <path d="m-22-34-8 20h16ZM22-38l-8 20h16Z" strokeWidth="1" /><path d="M-31-14h18c-2 6-16 6-18 0ZM13-18h18c-2 6-16 6-18 0Z" fill="#e4c274" stroke="none" />
          <path d="m-26-19 2-3h5l2 3-4.500 5Z" fill="#f3f8fb" stroke="none" />
        </g>
      )}
      {kind === 3 && ( // tray of passed stones
        <g>
          <path d="m-26-3 28-14 26 13L0 10Z" fill="#1d1c1a" stroke="#c9a24b" strokeWidth="1.5" />
          {[[-12, -5, '#345fc4'], [1, -11, '#b3263e'], [2, 1, '#cfdce5'], [15, -5, '#1f8d62']].map(([a, b, f], i) => <path key={i} d={`m${a} ${b}  3-3h5l3 3-5.500 6Z`} fill={f as string} />)}
        </g>
      )}
    </g>
  )
}

const DESKS = [
  { x: 1.7, y: 2, coat: ['#3f6f9e', '#315a83'], hair: '#2b1d15' },
  { x: 6.3, y: 2, coat: ['#8a6bb8', '#6f5499'], hair: '#5a3218' },
  { x: 1.7, y: 5.2, coat: ['#b8743f', '#965b2e'], hair: '#1c1715' },
  { x: 6.3, y: 5.2, coat: ['#4d8767', '#3b6d52'], hair: '#3a2517' },
] as const

function Desk({ i, mode, on }: { i: number; mode: Mode; on: boolean }) {
  const { x, y, coat, hair } = DESKS[i]
  const c: [string, string] = mode === 'stones' ? ['#f3ede0', '#d0c6b2'] : [coat[0], coat[1]]
  return (
    <g>
      <polygon points={pts([x - 0.55, y - 0.35, 0], [x + 2.75, y - 0.35, 0], [x + 2.75, y + 2.3, 0], [x - 0.55, y + 2.3, 0])}
        fill={on ? '#d9bd7b' : '#cbb58c'} stroke={on ? '#fff3d0' : '#a98e60'} strokeWidth={on ? 3 : 1.5} />
      <Box x={x + 0.1} y={y + 0.1} w={0.14} d={0.14} h={1.2} c={STEEL} />
      <Box x={x + 0.1} y={y + 0.86} w={0.14} d={0.14} h={1.2} c={STEEL} />
      <Box x={x + 1.55} y={y + 0.12} z={0.3} w={0.55} d={0.86} h={0.95} c={WHITE} />
      <Box x={x} y={y} z={1.2} w={2.2} d={1.1} h={0.12} c={WOOD} />
      {mode === 'build' ? <Screen x={x + 0.55} y={y} kind={i} /> : <Tool x={x} y={y} kind={i} />}
      <Agent x={x + 0.35} y={y + 1.55} coat={c} hair={hair} delay={i * -0.45} />
    </g>
  )
}

/** The isometric workshop: four agents at desks, building the site or checking stones. */
export function Workshop({ mode, active }: { mode: Mode; active: number | null }) {
  const W = 10, D = 8, H = 3.9
  return (
    <svg viewBox="-250 -150 560 480" className="block w-full" role="img"
      aria-label={mode === 'build' ? 'Four agents at desks in a gem workshop, building the UK Enterprises website' : 'Four inspectors at desks in a gem workshop, checking and listing stones'}>
      <Box x={0} y={0} z={-0.35} w={W} d={D} h={0.35} c={['#8b5e34', '#5e3d1f', '#4c3118']} />
      {Array.from({ length: 15 }, (_, i) => <polyline key={i} points={pts([0, (i + 1) * 0.5, 0], [W, (i + 1) * 0.5, 0])} stroke="#6f4926" strokeWidth="0.8" />)}
      {/* walls */}
      <polygon points={pts([0, 0, 0], [0, D, 0], [0, D, H], [0, 0, H])} fill="#a99a7c" />
      <polygon points={pts([0, 0, 0], [W, 0, 0], [W, 0, H], [0, 0, H])} fill="#c4b594" />
      <polygon points={pts([0, 0, H], [W, 0, H], [W, -0.2, H], [-0.2, -0.2, H], [-0.2, D, H], [0, D, H])} fill="#eadfc4" />
      {/* right wall: sign and gem drawers */}
      <Face x={0.7} y={0} z={3.25} side="left">
        <text x="0" y="0" fontSize="21" fontWeight="600" fill="#4b3a17" style={{ fontFamily: 'var(--font-wordmark)' }}>UK Enterprises</text>
        <path d="M0 9h124" stroke="#80601a" strokeWidth="1.5" />
      </Face>
      <Box x={5.3} y={0} w={4.3} d={0.6} h={2.4} c={['#6d4a27', '#553718', '#432a11']} />
      <Face x={5.3} y={0.6} z={2.4} side="left">
        {Array.from({ length: 24 }, (_, i) => {
          const cx = 5 + (i % 6) * 23.2, cy = 5 + Math.floor(i / 6) * 19
          return <g key={i}><rect x={cx} y={cy} width="20" height="16" fill="#7d5429" /><circle cx={cx + 10} cy={cy + 8} r="1.9" fill="#e4c274" /></g>
        })}
      </Face>
      {/* left wall: windows and the vault */}
      <Face x={0} y={1.1} z={3.3} side="right">
        {[0, 1].map((i) => <g key={i} transform={`translate(${i * 47} 0)`}><rect width="38" height="54" fill="#eadfc4" /><rect x="3" y="3" width="32" height="48" fill="#8fb3bd" /><path d="M3 51V32l14-10 18 14v15Z" fill="#6d95a0" /><path d="M19 3v48M3 27h32" stroke="#eadfc4" strokeWidth="2.5" /></g>)}
      </Face>
      <Box x={0} y={5} w={0.8} d={2.4} h={2.7} c={STEEL} />
      <Face x={0.8} y={5} z={2.7} side="right">
        <rect x="6" y="6" width="69" height="79" fill="#4c545a" /><circle cx="41" cy="45" r="26" fill="#6a737a" /><circle cx="41" cy="45" r="20" fill="#50585e" />
        <path d="M41 30v30M26 45h30M30.500 34.500l21 21M51.500 34.500l-21 21" stroke="#c9a24b" strokeWidth="3" strokeLinecap="round" /><circle cx="41" cy="45" r="5" fill="#e4c274" />
      </Face>
      {[0, 2, 1, 3].map((i) => <Desk key={i} i={i} mode={mode} on={active === i} />)}
      {/* plant at the open corner */}
      <Box x={9.1} y={1.1} w={0.55} d={0.55} h={0.55} c={['#3a2a18', '#a5633a', '#874c29']} />
      <g transform={`translate(${at(9.37, 1.37, 0.6).join(' ')})`} fill="#3f7a55">
        <path d="M0 2C-20-6-22-22-20-30-8-26-1-12 0 2Z" /><path d="M0 2C16-8 20-20 17-32 6-26 0-12 0 2Z" fill="#356848" /><path d="M0 2C-8-16-4-32 0-42 7-30 6-14 0 2Z" fill="#569a6e" />
      </g>
    </svg>
  )
}
