import { cache } from 'react'
import { createClient } from '@/lib/supabase/server'

export type Settings = {
  name: string
  timezone: string
  min_notice_days: number
  deposit_deadline_hours: number
  booking_window_days: number
}

// One query per request, even if several components ask.
export const getSettings = cache(async (): Promise<Settings> => {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('business_settings')
    .select('name, timezone, min_notice_days, deposit_deadline_hours, booking_window_days')
    .single()
  if (error) {
    console.error('getSettings failed:', error.message)
    throw new Error('Could not load settings')
  }
  return data
})