import { admin, anonClient, createTestUser, deleteTestUser, makeOwner, type TestUser } from './helpers/supabase'

async function windowDays(): Promise<number> {
  const { data, error } = await admin().from('business_settings').select('booking_window_days').single()
  if (error) throw error
  return data.booking_window_days
}

describe('business_settings', () => {
  let client: TestUser
  let owner: TestUser
  let original: number

  beforeAll(async () => {
    client = await createTestUser('set-client')
    owner = await createTestUser('set-owner')
    await makeOwner(owner.id)
    original = await windowDays()
  })

  afterAll(async () => {
    await deleteTestUser(client.id)
    await deleteTestUser(owner.id)
  })

  afterEach(async () => {
    await admin().from('business_settings').update({ booking_window_days: original }).eq('id', true)
  })

  test('visitor can read the public settings', async () => {
    const { data, error } = await anonClient()
      .from('business_settings')
      .select('name, timezone, min_notice_days, deposit_deadline_hours, booking_window_days')
      .single()
    expect(error).toBeNull()
    expect(typeof data?.booking_window_days).toBe('number')
  })

  test.each(['visitor', 'client'] as const)('%s cannot change settings', async (who) => {
    const c = who === 'visitor' ? anonClient() : client.client
    await c.from('business_settings').update({ booking_window_days: original + 1 }).eq('id', true)
    expect(await windowDays()).toBe(original)
  })

  test('owner can change the window', async () => {
    const { data, error } = await owner.client
      .from('business_settings')
      .update({ booking_window_days: 90 })
      .eq('id', true)
      .select('booking_window_days')
    expect(error).toBeNull()
    expect(data).toEqual([{ booking_window_days: 90 }])
  })

  test('database rejects an out-of-range window', async () => {
    for (const bad of [0, 366]) {
      const { error } = await admin().from('business_settings').update({ booking_window_days: bad }).eq('id', true)
      expect(error?.code).toBe('23514')
    }
  })
})