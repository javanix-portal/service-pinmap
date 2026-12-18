import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { ColourSwatches } from './ColourSwatches'

describe('ColourSwatches', () => {
  it('offers the eight colours as named radios', () => {
    render(<ColourSwatches value="red" onChange={() => undefined} />)
    expect(screen.getAllByRole('radio').map((r) => r.getAttribute('aria-label'))).toEqual([
      'Red',
      'Orange',
      'Amber',
      'Green',
      'Teal',
      'Blue',
      'Violet',
      'Pink',
    ])
  })

  it('marks the current colour and reports the chosen one', async () => {
    const onChange = vi.fn()
    render(<ColourSwatches value="teal" onChange={onChange} />)
    expect(screen.getByRole('radio', { name: 'Teal' })).toHaveAttribute('aria-checked', 'true')
    expect(screen.getByRole('radio', { name: 'Red' })).toHaveAttribute('aria-checked', 'false')
    await userEvent.click(screen.getByRole('radio', { name: 'Violet' }))
    expect(onChange).toHaveBeenCalledExactlyOnceWith('violet')
  })

  it('can be switched off while a save runs', () => {
    render(<ColourSwatches value="red" onChange={() => undefined} disabled />)
    for (const radio of screen.getAllByRole('radio')) expect(radio).toBeDisabled()
  })
})
