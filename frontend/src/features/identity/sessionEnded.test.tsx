import { render, screen } from '@testing-library/react'
import { act } from 'react'
import { afterEach, describe, expect, it } from 'vitest'
import { LoginPage } from './LoginPage'
import { markSessionEnded, resetSessionEnded } from '@javanix-portal/widgets'

afterEach(() => resetSessionEnded())

describe('the sign-in screen after a session ended', () => {
  it('says nothing about a session for a visitor who simply arrived', () => {
    render(<LoginPage failed={false} />)
    expect(screen.queryByText(/session has ended/i)).toBeNull()
  })

  it('says that the session has ended when a request was answered with 401 during a session', () => {
    render(<LoginPage failed={false} />)
    act(() => markSessionEnded())
    expect(screen.getByRole('alert')).toHaveTextContent('Your session has ended. Please sign in again.')
    expect(screen.getByRole('link', { name: 'Sign in' })).toBeInTheDocument()
  })
})
