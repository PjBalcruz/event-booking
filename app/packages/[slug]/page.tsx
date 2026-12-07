import Link from 'next/link'
import { notFound } from 'next/navigation'
import { connection } from 'next/server'
import { getPackage } from '@/lib/catalog'
import { formatPrice } from '@/lib/format-price'

export default async function PackagePage({ params }: { params: Promise<{ slug: string }> }) {
  await connection()
  const { slug } = await params
  const pkg = await getPackage(slug)
  if (!pkg) notFound()
  return (
    <main className="mx-auto max-w-3xl p-4">
      <Link href="/packages" className="underline">← All packages</Link>
      <h1 className="mt-4 text-2xl font-semibold">{pkg.name}</h1>
      <p className="mt-1 font-semibold">{formatPrice(pkg.price_centavos)}</p>
      <p className="mt-4">{pkg.description}</p>
      <h2 className="mt-6 text-lg font-medium">Included</h2>
      <ul className="mt-2 list-disc pl-6">
        {pkg.inclusions.map((item) => <li key={item}>{item}</li>)}
      </ul>
    </main>
  )
}