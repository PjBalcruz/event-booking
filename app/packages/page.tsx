import Link from 'next/link'
import { connection } from 'next/server'
import { listPackages } from '@/lib/catalog'
import { formatPrice } from '@/lib/format-price'

export default async function PackagesPage() {
  await connection()
  const packages = await listPackages()
  return (
    <main className="mx-auto max-w-3xl p-4">
      <h1 className="text-2xl font-semibold">Packages</h1>
      {packages.length === 0 ? (
        <p className="mt-6 opacity-70">No packages available yet. Please check back soon.</p>
      ) : (
        <ul className="mt-6 grid gap-4 sm:grid-cols-2">
          {packages.map((p) => (
            <li key={p.id} className="rounded border p-4">
              <h2 className="text-lg font-medium">
                <Link href={`/packages/${p.slug}`} className="underline">{p.name}</Link>
              </h2>
              <p className="mt-1 opacity-70">{p.description}</p>
              <p className="mt-2 font-semibold">{formatPrice(p.price_centavos)}</p>
            </li>
          ))}
        </ul>
      )}
    </main>
  )
}