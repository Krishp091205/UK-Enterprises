import { Suspense } from 'react'
import { requireRole } from '@/lib/accounts/auth'
import { AdminNav } from './AdminNav'

async function Guard({ children }: { children: React.ReactNode }) {
  await requireRole('admin')
  return <>{children}</>
}

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <div>
      <div className="border-b border-line bg-vault">
        <AdminNav />
      </div>
      <Suspense fallback={<p className="mx-auto max-w-6xl px-6 py-12 text-stone">Loading…</p>}>
        <Guard>{children}</Guard>
      </Suspense>
    </div>
  )
}
