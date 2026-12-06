import { Suspense } from 'react'
import { connection } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { SignInButton } from './sign-in-button'

async function Account() {
  await connection()
  const supabase = await createClient()
  const { data } = await supabase.auth.getClaims()
  const email = data?.claims?.email

  return email ? (
    <form action="/auth/signout" method="post" className="space-y-4">
      <p>Signed in as {String(email)}</p>
      <button className="rounded border px-4 py-2">Sign out</button>
    </form>
  ) : (
    <SignInButton />
  )
}

export default function LoginPage() {
  return (
    <main className="p-8">
      <Suspense fallback={<p>Loading…</p>}>
        <Account />
      </Suspense>
    </main>
  )
}