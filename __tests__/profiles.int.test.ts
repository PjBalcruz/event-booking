/** @jest-environment node */
import {
  admin,
  anonClient,
  createTestUser,
  deleteTestUser,
  makeOwner,
  type TestUser,
} from './helpers/supabase'

let a: TestUser
let b: TestUser
let owner: TestUser

beforeAll(async () => {
  a = await createTestUser('client-a')
  b = await createTestUser('client-b')
  owner = await createTestUser('owner')
  await makeOwner(owner.id)
})

afterAll(async () => {
  for (const user of [a, b, owner]) await deleteTestUser(user.id)
})

test('new users start as clients', async () => {
  const { data } = await admin().from('profiles').select('role').eq('id', a.id).single()
  expect(data?.role).toBe('client')
})

test('client A sees only their own profile', async () => {
  const { data } = await a.client.from('profiles').select('id')
  expect(data).toEqual([{ id: a.id }])
})

test('client A cannot read client B by id', async () => {
  const { data } = await a.client.from('profiles').select('id').eq('id', b.id)
  expect(data).toEqual([])
})

test('client A cannot change their own role', async () => {
  const { error } = await a.client.from('profiles').update({ role: 'owner' }).eq('id', a.id)
  expect(error).not.toBeNull()
  const { data } = await admin().from('profiles').select('role').eq('id', a.id).single()
  expect(data?.role).toBe('client')
})

test('client A cannot edit client B', async () => {
  const { data } = await a.client
    .from('profiles')
    .update({ full_name: 'hacked' })
    .eq('id', b.id)
    .select()
  expect(data).toEqual([])
})

test('Owner sees all profiles', async () => {
  const { data } = await owner.client
    .from('profiles')
    .select('id')
    .in('id', [a.id, b.id, owner.id])
  expect(data).toHaveLength(3)
})

test('signed-out visitors get no profile data', async () => {
  const { data, error } = await anonClient().from('profiles').select('id')
  expect(error).not.toBeNull()
  expect(data).toBeNull()
})