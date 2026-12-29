'use server'

import { revalidatePath } from 'next/cache'
import { requireRole } from '@/lib/accounts/auth'
import { isUuid } from '@/lib/shared/format'
import { createAdminClient } from '@/lib/supabase/admin'
import { approveApplicationCore, rejectApplicationCore } from '@/lib/accounts/collectors'

export async function approveApplication(id: string): Promise<{ ok: true } | { error: string }> {
  await requireRole('admin')
  if (!isUuid(id)) return { error: 'Invalid request.' }
  const r = await approveApplicationCore(createAdminClient(), id)
  revalidatePath('/admin/collectors')
  return r
}

export async function rejectApplication(id: string): Promise<{ ok: true } | { error: string }> {
  await requireRole('admin')
  if (!isUuid(id)) return { error: 'Invalid request.' }
  const r = await rejectApplicationCore(createAdminClient(), id)
  revalidatePath('/admin/collectors')
  return r
}
