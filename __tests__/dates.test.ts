import { addDays, todayIn } from '@/lib/dates'

/*
 * Date helpers work on plain 'YYYY-MM-DD' strings with UTC math. These tests
 * cover the cases most likely to break: month and year boundaries and a leap
 * day. I also check that "today" comes back in the same string format for the
 * business timezone, since the availability page depends on both.
 */
test('addDays crosses month, year and leap day', () => {
  expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
  expect(addDays('2028-02-28', 1)).toBe('2028-02-29')
  expect(addDays('2026-12-07', 0)).toBe('2026-12-07')
})

test('todayIn returns a date string', () => {
  expect(todayIn('Asia/Manila')).toMatch(/^\d{4}-\d{2}-\d{2}$/)
})