import { createClient } from '@/lib/supabase/server'
import { addDays, todayIn } from '@/lib/dates'
import { getSettings } from '@/lib/settings'

export async function getAvailability(): Promise<{ day: string; available: boolean }[]> {
  const { timezone, booking_window_days: windowDays } = await getSettings()
  const from = todayIn(timezone)
  const to = addDays(from, windowDays - 1)
  const supabase = await createClient()
  const { data, error } = await supabase.rpc('get_unavailable_dates', { p_from: from, p_to: to })
  if (error) {
    console.error('getAvailability failed:', error.message)
    throw new Error('Could not load availability')
  }
  const taken = new Set<string>(data)
  return Array.from({ length: windowDays }, (_, i) => {
    const day = addDays(from, i)
    return { day, available: !taken.has(day) }
  })
}