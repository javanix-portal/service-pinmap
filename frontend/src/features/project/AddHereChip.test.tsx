import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { LocaleProvider } from '../../i18n'
import { AddHereChip } from './AddHereChip'

const chip = { lat: 43.3, lon: -2.9, at: { x: 180, y: 300, width: 360, height: 640 } }

function setup() {
  const onChoose = vi.fn()
  const onDismiss = vi.fn()
  render(
    <LocaleProvider locale="en">
      <AddHereChip chip={chip} onChoose={onChoose} onDismiss={onDismiss} />
    </LocaleProvider>,
  )
  return { onChoose, onDismiss }
}

describe('AddHereChip', () => {
  it('shows a labelled chip and opens nothing by itself', () => {
    const { onChoose } = setup()
    expect(screen.getByRole('button', { name: 'Add pin here' })).toBeInTheDocument()

    expect(onChoose).not.toHaveBeenCalled()
  })

  it('is chosen by a click', async () => {
    const { onChoose, onDismiss } = setup()
    await userEvent.click(screen.getByRole('button', { name: 'Add pin here' }))
    expect(onChoose).toHaveBeenCalledOnce()
    expect(onDismiss).not.toHaveBeenCalled()
  })

  it('is dismissed by Escape', () => {
    const { onDismiss } = setup()
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(onDismiss).toHaveBeenCalledOnce()
  })

  it('is dismissed by a press elsewhere', () => {
    const { onDismiss } = setup()
    fireEvent.pointerDown(document.body)
    expect(onDismiss).toHaveBeenCalledOnce()
  })

  it('is not dismissed by a press on itself', () => {
    const { onDismiss } = setup()
    fireEvent.pointerDown(screen.getByRole('button', { name: 'Add pin here' }))
    expect(onDismiss).not.toHaveBeenCalled()
  })

  it('ignores other keys', () => {
    const { onDismiss } = setup()
    fireEvent.keyDown(document, { key: 'a' })
    expect(onDismiss).not.toHaveBeenCalled()
  })
})
