import { admin, anonClient, createTestUser, deleteTestUser, makeOwner, type TestUser } from './helpers/supabase'

/*
 * Checks the booking tables through the real API, each action as that test
 * user. I cover the rules that matter most: a client only sees their own
 * bookings, nobody writes to the tables directly, the open-inquiry limit
 * holds even when requests arrive at the same moment, and bad input is
 * refused by the database itself, not only by the form.
 */
describe('create_booking and booking tables', () => {
  const users: TestUser[] = []
  const newUser = async (label: string) => {
    const u = await createTestUser(label)
    users.push(u)
    return u
  }

  let clientA: TestUser
  let clientB: TestUser
  let owner: TestUser
  let activePackageId: string
  let retiredPackageId: string
  let maxOpen: number
  let firstId: string

  const args = (over: Record<string, unknown> = {}) => ({
    p_package_id: activePackageId,
    p_event_type: 'birthday',
    p_event_date: '2031-05-10',
    p_start_time: '15:00',
    p_venue: 'Demo venue, Demo City',
    p_service_area_id: null,
    p_contact_phone: '0917 000 0000',
    p_details: 'Fake test booking',
    ...over,
  })
  const create = (u: TestUser, over: Record<string, unknown> = {}) =>
    u.client.rpc('create_booking', args(over))

  beforeAll(async () => {
    clientA = await newUser('book-a')
    clientB = await newUser('book-b')
    owner = await newUser('book-owner')
    await makeOwner(owner.id)

    const pkgs = await admin().from('packages').select('id, is_active')
    activePackageId = pkgs.data!.find((p) => p.is_active)!.id
    retiredPackageId = pkgs.data!.find((p) => !p.is_active)!.id
    const settings = await admin().from('business_settings').select('max_open_inquiries').single()
    maxOpen = settings.data!.max_open_inquiries
  })

  afterAll(async () => {
    await admin().from('bookings').delete().in('client_id', users.map((u) => u.id))
    for (const u of users) await deleteTestUser(u.id)
  })

  test('client creates a booking and sees it', async () => {
    const { data: id, error } = await create(clientA)
    expect(error).toBeNull()
    firstId = id
    const { data } = await clientA.client
      .from('bookings')
      .select('reference_code, status, package_snapshot')
      .eq('id', id)
      .single()
    expect(data?.status).toBe('inquiry')
    expect(data?.reference_code).toMatch(/^EB-[0-9A-F]{10}$/)
    expect(data?.package_snapshot.name).toEqual(expect.any(String))
  })

  test('another client cannot see it, the owner can', async () => {
    const other = await clientB.client.from('bookings').select('id').eq('id', firstId)
    expect(other.data).toEqual([])
    const asOwner = await owner.client.from('bookings').select('id').eq('id', firstId)
    expect(asOwner.data).toHaveLength(1)
  })

  test('visitor cannot create or read bookings', async () => {
    const created = await anonClient().rpc('create_booking', args())
    expect(created.error).not.toBeNull()
    const read = await anonClient().from('bookings').select()
    expect(read.error).not.toBeNull()
  })

  test('refuses an inquiry over the limit from settings', async () => {
    const user = await newUser('book-limit')
    for (let i = 0; i < maxOpen; i++) {
      expect((await create(user)).error).toBeNull()
    }
    const over = await create(user)
    expect(over.error?.message).toBe('TOO_MANY_OPEN')
  })

  test('simultaneous requests cannot exceed the limit', async () => {
    const user = await newUser('book-race')
    const results = await Promise.all(Array.from({ length: maxOpen + 3 }, () => create(user)))
    expect(results.filter((r) => !r.error)).toHaveLength(maxOpen)
  })

  test('rejects a date inside the notice period', async () => {
    const { error } = await create(clientB, { p_event_date: '2020-01-01' })
    expect(error?.message).toBe('TOO_SOON')
  })

  test('rejects a date that is already taken', async () => {
    await admin().from('calendar_days').insert({ day: '2031-06-01', kind: 'block' })
    try {
      const { error } = await create(clientB, { p_event_date: '2031-06-01' })
      expect(error?.message).toBe('DATE_TAKEN')
    } finally {
      await admin().from('calendar_days').delete().eq('day', '2031-06-01')
    }
  })

  test('rejects an inactive package', async () => {
    const { error } = await create(clientB, { p_package_id: retiredPackageId })
    expect(error?.message).toBe('PACKAGE_NOT_FOUND')
  })

  test.each([
    ['venue too long', { p_venue: 'x'.repeat(201) }],
    ['blank venue', { p_venue: '' }],
    ['details too long', { p_details: 'x'.repeat(2001) }],
  ] as const)('database refuses text limits: %s', async (_name, over) => {
    const { error } = await create(clientB, over)
    expect(error?.code).toBe('23514')
  })

  test('nobody can write to bookings directly', async () => {
    const insert = await clientA.client.from('bookings').insert({
      client_id: clientA.id, event_type: 'other', event_date: '2031-07-01',
      start_time: '10:00', venue: 'x', contact_phone: '0917 000 0000', status: 'confirmed',
    })
    expect(insert.error).not.toBeNull()
    await clientA.client.from('bookings').update({ status: 'confirmed' }).eq('id', firstId)
    await clientA.client.from('bookings').delete().eq('id', firstId)
    const { data } = await admin().from('bookings').select('status').eq('id', firstId).single()
    expect(data?.status).toBe('inquiry')
  })

  test('client cannot read the audit trail or owner notes', async () => {
    await admin().from('owner_notes').insert({ booking_id: firstId, author_id: owner.id, body: 'fake note' })
    const notes = await clientA.client.from('owner_notes').select()
    const events = await clientA.client.from('booking_events').select()
    expect(notes.data).toEqual([])
    expect(events.data).toEqual([])
    const ownerEvents = await owner.client.from('booking_events').select().eq('booking_id', firstId)
    expect(ownerEvents.data!.length).toBeGreaterThan(0)
  })
})