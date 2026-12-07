import { createClient } from '@/lib/supabase/server'
import { addDays, todayInManila } from '@/lib/dates'

export const WINDOW_DAYS = 60

export async function getAvailability(): Promise<{ day: string; available: boolean }[]> {
  const from = todayInManila()
  const to = addDays(from, WINDOW_DAYS - 1)
  const supabase = await createClient()
  const { data, error } = await supabase.rpc('get_unavailable_dates', { p_from: from, p_to: to })
  if (error) {
    console.error('getAvailability failed:', error.message)
    throw new Error('Could not load availability')
  }
  const taken = new Set<string>(data)
  return Array.from({ length: WINDOW_DAYS }, (_, i) => {
    const day = addDays(from, i)
    return { day, available: !taken.has(day) }
  })
}