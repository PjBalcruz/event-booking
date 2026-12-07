import { connection } from 'next/server'
import { getAvailability, WINDOW_DAYS } from '@/lib/availability'
import { formatDay } from '@/lib/dates'

export default async function AvailabilityPage() {
  await connection()
  const days = await getAvailability()
  return (
    <main className="mx-auto max-w-3xl p-4">
      <h1 className="text-2xl font-semibold">Availability</h1>
      <p className="mt-1 opacity-70">The next {WINDOW_DAYS} days. We take one event per day.</p>
      <ul className="mt-6 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {days.map(({ day, available }) => (
          <li key={day} className="rounded border p-2">
            <span className="block">{formatDay(day)}</span>
            <span className={available ? 'font-medium' : 'opacity-60'}>
              {available ? 'Available' : 'Unavailable'}
            </span>
          </li>
        ))}
      </ul>
    </main>
  )
}