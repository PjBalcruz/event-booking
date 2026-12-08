import Link from 'next/link'
import { Suspense } from 'react'
import { connection } from 'next/server'
import { getSettings } from '@/lib/settings'

async function BusinessName() {
  await connection()
  const { name } = await getSettings()
  return <>{name}</>
}

export default function Home() {
  return (
    <main className="mx-auto max-w-3xl p-4">
      <h1 className="text-3xl font-semibold">
        <Suspense fallback="…">
          <BusinessName />
        </Suspense>
      </h1>
      <p className="mt-2 opacity-70">Birthdays, proposals and weddings, styled for you. Demo site with fake data.</p>
      <Link href="/packages" className="mt-6 inline-block rounded border px-4 py-2">See packages</Link>
      <Link href="/availability" className="ml-2 mt-6 inline-block rounded border px-4 py-2">Check dates</Link>
    </main>
  )
}