'use server'

import { redirect } from 'next/navigation'
import { getProfile, homeFor } from '@/lib/auth'

export async function finishSetup() {
  const profile = await getProfile()
  redirect(profile ? homeFor(profile) : '/')
}
