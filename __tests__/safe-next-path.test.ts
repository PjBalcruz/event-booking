import { safeNextPath } from '../lib/safe-next-path'

test('keeps local paths', () => {
  expect(safeNextPath('/login')).toBe('/login')
})

test.each([null, undefined, '', 'evil.com', 'https://evil.com', '//evil.com', '/\\evil.com'])(
  'refuses %p',
  (value) => {
    expect(safeNextPath(value)).toBe('/')
  },
)