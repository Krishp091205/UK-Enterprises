import { Suspense } from 'react'
import { requireRole } from '@/lib/auth'
import { createClient } from '@/lib/supabase/server'
import { ReviewButtons } from './ReviewButtons'

export const metadata = { title: 'Admin · Collectors' }

type App = {
  id: string; full_name: string; email: string; phone: string; business_name: string
  city: string; note: string | null; status: string; created_at: string
}

const fmt = (d: string) => new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })

async function Applications() {
  await requireRole('admin')
  const supabase = await createClient()
  const [p, d] = await Promise.all([
    supabase.from('collector_applications').select('*').eq('status', 'pending').order('created_at', { ascending: false }),
    supabase.from('collector_applications').select('*').neq('status', 'pending').order('created_at', { ascending: false }).limit(20),
  ])
  const failed = p.error ?? d.error
  if (failed) throw failed
  const pending = (p.data ?? []) as App[]
  const done = (d.data ?? []) as App[]
  const th = 'px-3 py-2 text-left text-xs uppercase tracking-wider text-stone'
  const td = 'px-3 py-3 align-top'
  return (
    <>
      <h2 className="mt-8 font-display text-2xl">Pending ({pending.length})</h2>
      <div className="mt-3 overflow-x-auto rounded-md border border-line">
        <table className="w-full text-sm">
          <thead className="bg-vault"><tr>
            {['Name', 'Business', 'City', 'Phone', 'Email', 'Note', 'Date', ''].map((h) => <th key={h} className={th}>{h}</th>)}
          </tr></thead>
          <tbody>
            {pending.length === 0 && <tr><td colSpan={8} className="px-3 py-6 text-stone">No pending applications.</td></tr>}
            {pending.map((a) => (
              <tr key={a.id} className="border-t border-line">
                <td className={td}>{a.full_name}</td><td className={td}>{a.business_name}</td><td className={td}>{a.city}</td>
                <td className={td}>{a.phone}</td><td className={td}>{a.email}</td>
                <td className={`${td} max-w-xs text-stone`}>{a.note}</td><td className={td}>{fmt(a.created_at)}</td>
                <td className={td}><ReviewButtons id={a.id} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <h2 className="mt-10 font-display text-2xl">Recently processed</h2>
      <div className="mt-3 overflow-x-auto rounded-md border border-line">
        <table className="w-full text-sm">
          <tbody>
            {done.length === 0 && <tr><td className="px-3 py-6 text-stone">Nothing yet.</td></tr>}
            {done.map((a) => (
              <tr key={a.id} className="border-t border-line first:border-t-0">
                <td className={td}>{a.full_name}</td><td className={td}>{a.email}</td><td className={td}>{fmt(a.created_at)}</td>
                <td className={`${td} ${a.status === 'approved' ? 'text-emerald' : 'text-ruby'}`}>{a.status}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  )
}

export default function CollectorsPage() {
  return (
    <section className="mx-auto w-full max-w-6xl px-6 py-12">
      <h1 className="font-display text-4xl font-semibold">Collector applications</h1>
      <Suspense fallback={<p className="mt-6 text-stone">Loading…</p>}><Applications /></Suspense>
    </section>
  )
}
