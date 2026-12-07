'use client'

import { useRouter } from 'next/navigation'
import { startTransition } from 'react'

export default function Error({ reset }: { error: Error; reset: () => void }) {
  const router = useRouter()
  return (
    <main className="mx-auto max-w-3xl p-4">
      <h1 className="text-xl font-semibold">Something went wrong</h1>
      <p className="mt-2 opacity-70">We could not load this page. Please try again.</p>
      <button
        onClick={() =>
          startTransition(() => {
            router.refresh()
            reset()
          })
        }
        className="mt-4 rounded border px-4 py-2"
      >
        Try again
      </button>
    </main>
  )
}