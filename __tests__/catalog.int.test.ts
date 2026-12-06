/** @jest-environment node */
import { randomUUID } from 'node:crypto'
import {
  admin,
  anonClient,
  createTestUser,
  deleteTestUser,
  makeOwner,
  type TestUser,
} from './helpers/supabase'

type Row = { id: string; is_active: boolean }

const tag = randomUUID().slice(0, 8)
const validRules = {
  full_refund_days: 14,
  partial_refund_days: 4,
  partial_refund_pct: 50,
  free_reschedule_notice_days: 14,
  free_reschedule_count: 1,
}
const policyVersion = () => 900000 + Math.floor(Math.random() * 90000)
const ids = (rows: { id: string }[] | null) => (rows ?? []).map((r) => r.id)

let clientUser: TestUser
let ownerUser: TestUser
let activePackageId = ''
let inactivePackageId = ''
let activeAreaId = ''
let inactiveAreaId = ''
let publishedId = ''
const extraPackageIds: string[] = []

beforeAll(async () => {
  clientUser = await createTestUser('catalog-client')
  ownerUser = await createTestUser('catalog-owner')
  await makeOwner(ownerUser.id)

  const db = admin()
  const packages = await db
    .from('packages')
    .insert([
      { name: 'Active test', slug: `active-${tag}`, event_type: 'birthday', price_centavos: 100000, is_active: true },
      { name: 'Inactive test', slug: `inactive-${tag}`, event_type: 'proposal', price_centavos: 200000, is_active: false },
    ])
    .select('id, is_active')
  if (packages.error) throw packages.error
  const packageRows = packages.data as Row[]
  activePackageId = packageRows.find((p) => p.is_active)!.id
  inactivePackageId = packageRows.find((p) => !p.is_active)!.id

  const photos = await db.from('package_photos').insert([
    { package_id: activePackageId, path: 'test/active.jpg', alt_text: 'Active photo' },
    { package_id: inactivePackageId, path: 'test/inactive.jpg', alt_text: 'Inactive photo' },
  ])
  if (photos.error) throw photos.error

  const areas = await db
    .from('service_areas')
    .insert([
      { name: `Active area ${tag}`, is_active: true },
      { name: `Inactive area ${tag}`, is_active: false },
    ])
    .select('id, is_active')
  if (areas.error) throw areas.error
  const areaRows = areas.data as Row[]
  activeAreaId = areaRows.find((a) => a.is_active)!.id
  inactiveAreaId = areaRows.find((a) => !a.is_active)!.id
})

afterAll(async () => {
  const db = admin()
  const packageIds = [activePackageId, inactivePackageId, ...extraPackageIds].filter(Boolean)
  await db.from('package_photos').delete().in('package_id', packageIds)
  await db.from('packages').delete().in('id', packageIds)
  await db.from('service_areas').delete().in('id', [activeAreaId, inactiveAreaId].filter(Boolean))
  if (publishedId) await db.from('policy_versions').delete().eq('id', publishedId)
  await db.from('business_settings').update({ min_notice_days: 7 }).eq('id', true)
  for (const user of [clientUser, ownerUser]) if (user) await deleteTestUser(user.id)
})

test('visitors see only active packages', async () => {
  const { data } = await anonClient()
    .from('packages')
    .select('id')
    .in('id', [activePackageId, inactivePackageId])
  expect(ids(data)).toEqual([activePackageId])
})

test('visitors see photos of active packages only', async () => {
  const { data } = await anonClient()
    .from('package_photos')
    .select('package_id')
    .in('package_id', [activePackageId, inactivePackageId])
  expect(data).toEqual([{ package_id: activePackageId }])
})

test('visitors see only active service areas', async () => {
  const { data } = await anonClient()
    .from('service_areas')
    .select('id')
    .in('id', [activeAreaId, inactiveAreaId])
  expect(ids(data)).toEqual([activeAreaId])
})

test('visitors can read the business settings', async () => {
  const { data } = await anonClient().from('business_settings').select('name')
  expect(data).toHaveLength(1)
})

test('visitors cannot write anything', async () => {
  const insert = await anonClient()
    .from('packages')
    .insert({ name: 'x', slug: `x-${tag}`, event_type: 'other', price_centavos: 1 })
  expect(insert.error).not.toBeNull()
  const update = await anonClient().from('service_areas').update({ name: 'hacked' }).eq('id', activeAreaId)
  expect(update.error).not.toBeNull()
})

test('clients see only active packages, areas and photos', async () => {
  const packages = await clientUser.client
    .from('packages')
    .select('id')
    .in('id', [activePackageId, inactivePackageId])
  expect(ids(packages.data)).toEqual([activePackageId])
  const areas = await clientUser.client
    .from('service_areas')
    .select('id')
    .in('id', [activeAreaId, inactiveAreaId])
  expect(ids(areas.data)).toEqual([activeAreaId])
  const photos = await clientUser.client
    .from('package_photos')
    .select('package_id')
    .in('package_id', [activePackageId, inactivePackageId])
  expect(photos.data).toEqual([{ package_id: activePackageId }])
})

test('clients cannot create or change catalogue rows', async () => {
  const insert = await clientUser.client
    .from('packages')
    .insert({ name: 'x', slug: `y-${tag}`, event_type: 'other', price_centavos: 1 })
  expect(insert.error).not.toBeNull()
  const update = await clientUser.client
    .from('packages')
    .update({ name: 'hacked' })
    .eq('id', activePackageId)
    .select()
  expect(update.data).toEqual([])
  const { data } = await admin().from('packages').select('name').eq('id', activePackageId).single()
  expect(data?.name).toBe('Active test')
})

test('the Owner sees inactive packages, areas and photos', async () => {
  const packages = await ownerUser.client
    .from('packages')
    .select('id')
    .in('id', [activePackageId, inactivePackageId])
  expect(ids(packages.data).sort()).toEqual([activePackageId, inactivePackageId].sort())
  const areas = await ownerUser.client
    .from('service_areas')
    .select('id')
    .in('id', [activeAreaId, inactiveAreaId])
  expect(areas.data).toHaveLength(2)
  const photos = await ownerUser.client
    .from('package_photos')
    .select('package_id')
    .in('package_id', [activePackageId, inactivePackageId])
  expect(photos.data).toHaveLength(2)
})

test('the Owner can add and edit a package', async () => {
  const added = await ownerUser.client
    .from('packages')
    .insert({ name: 'Owner test', slug: `owner-${tag}`, event_type: 'wedding', price_centavos: 300000 })
    .select('id')
    .single()
  expect(added.error).toBeNull()
  if (!added.data) return
  extraPackageIds.push(added.data.id)
  const edited = await ownerUser.client
    .from('packages')
    .update({ is_active: false })
    .eq('id', added.data.id)
    .select('is_active')
  expect(edited.data).toEqual([{ is_active: false }])
})

test('nobody can delete a package through the API', async () => {
  const { error } = await ownerUser.client.from('packages').delete().eq('id', activePackageId)
  expect(error).not.toBeNull()
})

test('only the Owner can change business settings', async () => {
  const byClient = await clientUser.client
    .from('business_settings')
    .update({ min_notice_days: 9 })
    .eq('id', true)
    .select()
  expect(byClient.data).toEqual([])
  const byOwner = await ownerUser.client
    .from('business_settings')
    .update({ min_notice_days: 8 })
    .eq('id', true)
    .select('min_notice_days')
  expect(byOwner.data).toEqual([{ min_notice_days: 8 }])
})

test('bad policy publishing attempts are refused', async () => {
  const row = (publishedBy: string, rules: object = validRules) => ({
    version: policyVersion(),
    body: 'Test policy',
    rules,
    published_by: publishedBy,
  })
  const byClient = await clientUser.client.from('policy_versions').insert(row(clientUser.id))
  expect(byClient.error).not.toBeNull()
  const asSomeoneElse = await ownerUser.client.from('policy_versions').insert(row(clientUser.id))
  expect(asSomeoneElse.error).not.toBeNull()
  const badRules = await ownerUser.client.from('policy_versions').insert(row(ownerUser.id, {}))
  expect(badRules.error).not.toBeNull()
})

test('the Owner publishes a policy version and visitors can read it', async () => {
  const published = await ownerUser.client
    .from('policy_versions')
    .insert({ version: policyVersion(), body: 'Test policy', rules: validRules, published_by: ownerUser.id })
    .select('id')
    .single()
  expect(published.error).toBeNull()
  if (!published.data) return
  publishedId = published.data.id
  const { data } = await anonClient().from('policy_versions').select('id').eq('id', publishedId)
  expect(ids(data)).toEqual([publishedId])
})

test('published policy versions cannot be edited or deleted', async () => {
  const edit = await ownerUser.client.from('policy_versions').update({ body: 'changed' }).eq('id', publishedId)
  expect(edit.error).not.toBeNull()
  const remove = await ownerUser.client.from('policy_versions').delete().eq('id', publishedId)
  expect(remove.error).not.toBeNull()
})