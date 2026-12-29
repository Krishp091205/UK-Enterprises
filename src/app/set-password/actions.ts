'use server'

import { redirect } from 'next/navigation'
import { getProfile, homeFor } from '@/lib/accounts/auth'

export async function finishSetup() {
  const profile = await getProfile()
  redirect(profile ? homeFor(profile) : '/')
}
