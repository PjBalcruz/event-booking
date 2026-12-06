'use client'

import { createClient } from '@/lib/supabase/client'

export function SignInButton() {
  async function signIn() {
    await createClient().auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: `${window.location.origin}/auth/callback` },
    })
  }

  return (
    <button onClick={signIn} className="rounded border px-4 py-2">
      Sign in with Google
    </button>
  )
}