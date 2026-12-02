import { render, screen } from '@testing-library/react'

test('renders a heading', () => {
  render(<h1>Hello</h1>)
  expect(screen.getByRole('heading', { name: 'Hello' })).toBeInTheDocument()
})