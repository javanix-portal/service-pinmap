import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render as rtlRender, screen } from '@testing-library/react'
import { act } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { LoginPage } from './LoginPage'
import { markSessionEnded, resetSessionEnded } from '@javanix-portal/widgets'

// the screen asks for the address of apps.json (public) and the widgets read the portal links from it
function render(ui: React.ReactElement, links: object = {}) {
  vi.stubGlobal('fetch', async (request: Request | string) => {
    const url = typeof request === 'string' ? request : request.url
    const body = url.endsWith('/api/v1/portal')
      ? { appsUrl: 'https://portal.example.invalid/apps.json' }
      : { version: 1, apps: [], portal: links }
    return new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } })
  })
  return rtlRender(<QueryClientProvider client={new QueryClient()}>{ui}</QueryClientProvider>)
}

afterEach(() => {
  resetSessionEnded()
  vi.unstubAllGlobals()
})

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

describe('the legal links of the sign-in screen', () => {
  it('shows the portal pages given by apps.json, without a session', async () => {
    render(<LoginPage failed={false} />, {
      privacyUrl: 'https://portal.example.invalid/privacy',
      termsUrl: 'https://portal.example.invalid/terms',
    })
    expect(await screen.findByRole('link', { name: 'Privacy Policy' })).toHaveAttribute(
      'href',
      'https://portal.example.invalid/privacy',
    )
    expect(screen.getByRole('link', { name: 'Terms of Use' })).toBeInTheDocument()
  })
})
