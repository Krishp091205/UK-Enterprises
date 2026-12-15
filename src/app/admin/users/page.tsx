import { requireRole } from '@/lib/auth'
import { createClient } from '@/lib/supabase/server'
import { SellerButtons, SupplierForm } from '../AdminControls'

export const instant = false

type P = { id: string; role: string; buyer_tier: string | null; seller_kind: string | null; full_name: string | null; business_name: string | null; status: string }

export default async function UsersPage() {
  await requireRole('admin')
  const supabase = await createClient()
  const { data, error } = await supabase.from('profiles').select('id,role,buyer_tier,seller_kind,full_name,business_name,status').order('role').order('full_name')
  if (error) throw error
  const users = (data ?? []) as P[]
  const pending = users.filter((u) => u.role === 'seller' && u.status === 'pending')
  const th = 'px-3 py-2.5 text-left text-xs font-medium text-stone'
  const td = 'px-3 py-3 align-top'
  const kind = (u: P) => (u.role === 'buyer' ? (u.buyer_tier === 'collector' ? 'Collector' : 'Open buyer') : u.role === 'seller' ? (u.seller_kind === 'private' ? 'Private supplier' : 'Open seller') : 'Admin')
  return (
    <section className="mx-auto w-full max-w-6xl px-6 py-12">
      <h1 className="font-display text-4xl font-semibold">Users</h1>

      <h2 className="mt-8 font-display text-2xl font-semibold">Sellers awaiting approval ({pending.length})</h2>
      <div className="mt-3 overflow-x-auto border border-line">
        <table className="w-full text-sm">
          <tbody>
            {pending.length === 0 && <tr><td className="px-3 py-6 text-stone">No sellers are waiting.</td></tr>}
            {pending.map((u) => (
              <tr key={u.id} className="border-t border-line first:border-t-0">
                <td className={td}>{u.full_name ?? 'Unnamed'}</td>
                <td className={`${td} text-stone`}>{u.business_name ?? ''}</td>
                <td className={td}><SellerButtons id={u.id} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h2 className="mt-10 font-display text-2xl font-semibold">Add a private supplier</h2>
      <p className="mt-1 text-sm text-stone">Their stones show as UK Enterprises Collection, and payouts go to UK Enterprises.</p>
      <div className="mt-4 border border-line bg-vault p-5"><SupplierForm /></div>

      <h2 className="mt-12 font-display text-2xl font-semibold">All users ({users.length})</h2>
      <div className="mt-3 overflow-x-auto border border-line">
        <table className="w-full min-w-[40rem] text-sm">
          <thead className="bg-vault"><tr>{['Name', 'Business', 'Type', 'Status'].map((h) => <th key={h} className={th}>{h}</th>)}</tr></thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id} className="border-t border-line">
                <td className={td}>{u.full_name ?? 'Unnamed'}</td>
                <td className={`${td} text-stone`}>{u.business_name ?? ''}</td>
                <td className={td}>{kind(u)}</td>
                <td className={`${td} ${u.status === 'approved' ? 'text-emerald' : u.status === 'rejected' ? 'text-ruby' : 'text-gold-bright'}`}>{u.status}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}
