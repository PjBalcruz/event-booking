import { formatPrice } from '@/lib/format-price'

test('formats centavos as pesos', () => {
  expect(formatPrice(450000)).toBe('₱4,500.00')
  expect(formatPrice(0)).toBe('₱0.00')
})