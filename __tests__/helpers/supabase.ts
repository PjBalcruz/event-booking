import { randomUUID } from 'node:crypto'
import { createClient } from '@supabase/supabase-js'

const url = process.env.NEXT_PUBLIC_SUPABASE_URL!
const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!
const secretKey = process.env.SUPABASE_TEST_SECRET_KEY!
const options = { auth: { persistSession: false, autoRefreshToken: false } }

// Secret key: test setup and cleanup only. Never used for the checks themselves.
export const admin = () => createClient(url, secretKey, options)

export const anonClient = () => createClient(url, publishableKey, options)

export async function createTestUser(label: string) {
  const email = `${label}-${randomUUID()}@example.test`
  const password = `pw-${randomUUID()}`
  const { data, error } = await admin().auth.admin.createUser({
    email,
    password,
    email_confirm: true,
  })
  if (error) throw error

  const client = anonClient()
  const { error: signInError } = await client.auth.signInWithPassword({ email, password })
  if (signInError) throw signInError
  return { id: data.user.id, email, client }
}

export type TestUser = Awaited<ReturnType<typeof createTestUser>>

export async function makeOwner(userId: string) {
  const { error } = await admin().from('profiles').update({ role: 'owner' }).eq('id', userId)
  if (error) throw error
}

export async function deleteTestUser(userId: string) {
  // profiles.id is "on delete restrict", so remove the profile first.
  await admin().from('profiles').delete().eq('id', userId)
  await admin().auth.admin.deleteUser(userId)
}