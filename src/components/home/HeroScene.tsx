'use client'

import { useEffect, useState } from 'react'
import { Workshop, type Mode } from './Workshop'

// Build jobs are real ones from this site's own history. Stone jobs are examples.
const AGENTS: Record<Mode, { name: string; dot: string; jobs: string[] }[]> = {
  build: [
    { name: 'Catalogue', dot: 'bg-s-blue', jobs: ['Building the catalogue and stone pages', 'Showing 48 stones a page', 'Putting stone names in the tab title'] },
    { name: 'Accounts', dot: 'bg-s-purple', jobs: ['Adding buyer, seller and admin logins', 'Opening collector applications', 'Making login messages clearer'] },
    { name: 'Payments', dot: 'bg-gold-bright', jobs: ['Building orders and the payments panel', 'Letting an admin confirm payments', 'Ending reservations after 24 hours'] },
    { name: 'Security', dot: 'bg-emerald', jobs: ['Limiting repeated sign-in tries', 'Testing many buyers at once', 'Keeping certificates private'] },
  ],
  stones: [
    { name: 'Clarity', dot: 'bg-s-blue', jobs: ['Grading a sapphire under magnification', 'Comparing a grade with its certificate'] },
    { name: 'Authenticity', dot: 'bg-s-purple', jobs: ['Checking natural or lab-grown', 'Stating what an emerald is'] },
    { name: 'Carat', dot: 'bg-gold-bright', jobs: ['Weighing a round diamond', 'Matching the weight to the listing'] },
    { name: 'Listing', dot: 'bg-emerald', jobs: ['Adding a checked ruby to the catalogue', 'Turning away a stone that did not match'] },
  ],
}
// Where each agent's card floats over the drawing.
const SPOT = ['left-[4%] top-0 sm:left-[2%] sm:top-[4%]', 'right-0 top-[22%] sm:top-[29%]', 'left-0 top-[80%] sm:top-[76%]', 'right-0 top-[84%] sm:right-[3%] sm:top-[80%]']

export function HeroScene() {
  const [mode, setMode] = useState<Mode>('build')
  const [active, setActive] = useState<number | null>(null)
  const [tick, setTick] = useState(0)
  const [playing, setPlaying] = useState(true)

  useEffect(() => {
    if (!playing || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const t = setInterval(() => setTick((n) => n + 1), 1800)
    return () => clearInterval(t)
  }, [playing])

  const tab = 'flex min-h-9 items-center gap-2 whitespace-nowrap rounded-sm px-2.5 text-[13px] font-medium transition-colors'
  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
        <div role="group" aria-label="Highlight a desk" className="flex flex-wrap gap-0.5 max-sm:order-last">
          {AGENTS[mode].map((a, i) => (
            <button key={a.name} type="button" aria-pressed={active === i} onClick={() => setActive(active === i ? null : i)}
              className={`${tab} ${active === i ? 'bg-vault-2 text-ivory' : 'text-stone hover:text-ivory'}`}>
              <span className={`h-2 w-2 rotate-45 ${a.dot}`} />{a.name}
            </button>
          ))}
        </div>
        <div role="group" aria-label="What the room shows" className="flex rounded-sm border border-line bg-vault p-0.5">
          {([['build', 'The build'], ['stones', 'The stones']] as const).map(([m, text]) => (
            <button key={m} type="button" aria-pressed={mode === m} onClick={() => { setMode(m); setActive(null) }}
              className={`${tab} ${mode === m ? 'bg-vault-2 text-gold-bright' : 'text-stone hover:text-ivory'}`}>{text}</button>
          ))}
        </div>
      </div>

      <div className="relative mt-4 max-sm:pb-14 max-sm:pt-6">
        <Workshop mode={mode} active={active} />
        <ul className="contents">
          {AGENTS[mode].map((a, i) => {
            // Each agent spends three beats working and one beat done, out of step with the others.
            const t = tick + i, done = t % 4 === 3
            const dim = active !== null && active !== i
            return (
              <li key={a.name} className={`absolute w-[46%] max-w-56 rounded-sm border bg-ink/95 px-2.5 py-2 transition-opacity duration-300 sm:px-3 ${SPOT[i]} ${active === i ? 'z-10 border-gold' : 'border-line'} ${dim ? '*:opacity-35' : ''}`}>
                <p className="flex items-center justify-between gap-2 font-mono text-[11px] text-stone">
                  <span className="flex items-center gap-1.5 truncate"><span className={`h-1.5 w-1.5 shrink-0 rotate-45 ${a.dot}`} />{a.name}</span>
                  <span className={done ? 'text-emerald' : 'text-gold-bright'}>{done ? 'Done' : 'Working'}</span>
                </p>
                <p className="mt-1 text-xs font-medium leading-snug sm:text-[13px]">{a.jobs[Math.floor(t / 4) % a.jobs.length]}</p>
              </li>
            )
          })}
        </ul>
      </div>
      <p className="mt-3 flex flex-wrap items-center justify-between gap-x-4 label-mono">
        <span>{mode === 'build' ? 'Replay of real jobs from the build, 14 to 16 Dec 2026' : 'Example jobs from the factory check'}</span>
        <button type="button" onClick={() => setPlaying(!playing)} className="min-h-9 text-ivory hover:text-gold-bright motion-reduce:hidden">{playing ? 'Pause' : 'Play'}</button>
      </p>
    </div>
  )
}
