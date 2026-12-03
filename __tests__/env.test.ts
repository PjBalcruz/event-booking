import { parseEnv } from '../lib/env-schema'

const ok = {
  NEXT_PUBLIC_SUPABASE_URL: 'http://127.0.0.1:54321',
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'x',
}

test('accepts valid settings', () => {
  expect(parseEnv(ok).NEXT_PUBLIC_SUPABASE_URL).toBe(ok.NEXT_PUBLIC_SUPABASE_URL)
})

test('rejects a missing key', () => {
  expect(() => parseEnv({ NEXT_PUBLIC_SUPABASE_URL: ok.NEXT_PUBLIC_SUPABASE_URL })).toThrow()
})

test('rejects a bad url', () => {
  expect(() => parseEnv({ ...ok, NEXT_PUBLIC_SUPABASE_URL: 'nope' })).toThrow()
})