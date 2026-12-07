import { addDays } from '@/lib/dates'

test('addDays crosses month, year and leap day', () => {
  expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
  expect(addDays('2028-02-28', 1)).toBe('2028-02-29')
  expect(addDays('2026-12-07', 0)).toBe('2026-12-07')
})