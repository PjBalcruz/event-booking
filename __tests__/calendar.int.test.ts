import { randomUUID } from 'node:crypto'
import { admin, anonClient, createTestUser, deleteTestUser, makeOwner, type TestUser } from './helpers/supabase'

const DAYS = ['2031-03-10', '2031-03-11', '2031-03-12']

describe('calendar_days', () => {
  let client: TestUser
  let owner: TestUser

  beforeAll(async () => {
    client = await createTestUser('cal-client')
    owner = await createTestUser('cal-owner')
    await makeOwner(owner.id)
  })

  afterAll(async () => {
    await deleteTestUser(client.id)
    await deleteTestUser(owner.id)
  })

  // DAYS[0] is a block, DAYS[1] a booking, DAYS[2] stays free for the failing writes.
  beforeEach(async () => {
    const { error } = await admin()
      .from('calendar_days')
      .insert([
        { day: DAYS[0], kind: 'block', note: 'test block' },
        { day: DAYS[1], kind: 'booking', booking_id: randomUUID() },
      ])
    if (error) throw error
  })

  afterEach(async () => {
    await admin().from('calendar_days').delete().in('day', DAYS)
  })

  test('visitor sees only taken dates inside the range', async () => {
    const both = await anonClient().rpc('get_unavailable_dates', { p_from: DAYS[0], p_to: DAYS[1] })
    expect(both.error).toBeNull()
    expect(both.data).toEqual([DAYS[0], DAYS[1]])

    const narrow = await anonClient().rpc('get_unavailable_dates', { p_from: DAYS[1], p_to: DAYS[2] })
    expect(narrow.data).toEqual([DAYS[1]])
  })

  test('rejects a bad date range', async () => {
    const backwards = await anonClient().rpc('get_unavailable_dates', { p_from: DAYS[2], p_to: DAYS[0] })
    expect(backwards.error).not.toBeNull()
    const tooLong = await anonClient().rpc('get_unavailable_dates', { p_from: '2031-01-01', p_to: '2032-06-01' })
    expect(tooLong.error).not.toBeNull()
  })

  test('visitor cannot read the table', async () => {
    const { data, error } = await anonClient().from('calendar_days').select()
    expect(error).not.toBeNull()
    expect(data).toBeNull()
  })

  test('signed-in client sees no rows', async () => {
    const { data, error } = await client.client.from('calendar_days').select().in('day', DAYS)
    expect(error).toBeNull()
    expect(data).toEqual([])
  })

  test('owner can read rows', async () => {
    const { data, error } = await owner.client.from('calendar_days').select('day').in('day', DAYS).order('day')
    expect(error).toBeNull()
    expect(data).toEqual([{ day: DAYS[0] }, { day: DAYS[1] }])
  })

  test.each(['visitor', 'client', 'owner'] as const)('%s cannot write directly', async (who) => {
    const c = who === 'visitor' ? anonClient() : who === 'client' ? client.client : owner.client
    const insert = await c.from('calendar_days').insert({ day: DAYS[2], kind: 'block' })
    expect(insert.error).not.toBeNull()
    const update = await c.from('calendar_days').update({ note: 'x' }).eq('day', DAYS[0])
    expect(update.error).not.toBeNull()
    const del = await c.from('calendar_days').delete().eq('day', DAYS[0])
    expect(del.error).not.toBeNull()
  })

  test('one reservation per day, enforced by the database', async () => {
    const dup = await admin()
      .from('calendar_days')
      .insert({ day: DAYS[1], kind: 'booking', booking_id: randomUUID() })
    expect(dup.error?.code).toBe('23505')
  })

  test('kind and booking_id must match', async () => {
    const blockWithBooking = await admin()
      .from('calendar_days')
      .insert({ day: DAYS[2], kind: 'block', booking_id: randomUUID() })
    expect(blockWithBooking.error?.code).toBe('23514')
    const bookingWithout = await admin().from('calendar_days').insert({ day: DAYS[2], kind: 'booking' })
    expect(bookingWithout.error?.code).toBe('23514')
  })
})