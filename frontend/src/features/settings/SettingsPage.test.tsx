import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { SOURCE_URL } from './AboutSection'
import { SettingsPage } from './SettingsPage'

function renderPage(handler?: (request: Request) => Promise<Response>) {
  vi.stubGlobal(
    'fetch',
    handler ??
      (async () =>
        new Response(JSON.stringify({ version: '1.2.3', commit: 'abc' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        })),
  )
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <SettingsPage
        settings={{
          userId: 'u',
          timezone: 'UTC',
          locale: 'en',
          createdAt: '2026-01-01T00:00:00Z',
          updatedAt: '2026-01-01T00:00:00Z',
        }}
        settingsError={null}
      />
    </QueryClientProvider>,
  )
}

describe('the settings screen', () => {
  it('links to the source code next to the licence (AGPL section 13)', () => {
    renderPage()
    expect(screen.getByText('AGPL-3.0-or-later')).toBeInTheDocument()
    const link = screen.getByRole('link', { name: /Source code/ })
    expect(link).toHaveAttribute('href', SOURCE_URL)
    expect(SOURCE_URL).toBe('https://github.com/davydov-vyacheslav/javanix-pinmap')
  })

  it('links to the portal legal pages that apps.json gives, and shows no row for one it lacks', async () => {
    const json = (body: object) =>
      new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } })
    renderPage(async (request: Request | string) => {
      // apps.json is read with a plain URL, the API client sends Request objects
      const url = new URL(typeof request === 'string' ? request : request.url)
      if (url.pathname === '/api/v1/portal') return json({ appsUrl: 'https://portal.example.invalid/apps.json' })
      if (url.pathname === '/apps.json')
        return json({ version: 1, apps: [], portal: { privacyUrl: 'https://portal.example.invalid/privacy' } })
      return json({ version: '1', commit: 'x' })
    })
    expect(await screen.findByRole('link', { name: /Privacy Policy/ })).toHaveAttribute(
      'href',
      'https://portal.example.invalid/privacy',
    )
    expect(screen.queryByRole('link', { name: /Terms of Use/ })).toBeNull()
  })

  it('draws the destructive action in the danger colour', () => {
    renderPage()
    expect(screen.getByRole('button', { name: 'Delete account' }).className).toContain('pw-saction--danger')
  })

  it('shows the sections in the order shared with the other apps, with the server version', async () => {
    renderPage()
    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual([
      'Language and timezone',
      'About',
      'Account data',
    ])
    const about = within(screen.getByRole('region', { name: 'About' }))
    await waitFor(() => expect(about.getByText('1.2.3')).toBeInTheDocument())
    expect(about.getByText('Server version')).toBeInTheDocument()
  })

  it('has language and timezone rows and offers the device zone when it differs', () => {
    renderPage()
    expect(screen.getByRole('combobox', { name: 'Language' })).toBeInTheDocument()
    expect(screen.getByRole('combobox', { name: 'Timezone' })).toBeInTheDocument()
    const device = Intl.DateTimeFormat().resolvedOptions().timeZone
    const offered = screen.queryByRole('button', { name: `Use this device's timezone (${device})` })
    expect(offered !== null).toBe(device !== 'UTC')
  })

  it('sends the chosen timezone', async () => {
    const calls: { method: string; body: string }[] = []
    renderPage(async (request: Request) => {
      calls.push({ method: request.method, body: request.method === 'PATCH' ? await request.clone().text() : '' })
      return new Response(JSON.stringify({ version: '1.2.3', commit: 'abc' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    })
    fireEvent.change(screen.getByRole('combobox', { name: 'Timezone' }), { target: { value: 'Asia/Tokyo' } })
    await waitFor(() => expect(calls.some((c) => c.method === 'PATCH')).toBe(true))
    expect(JSON.parse(calls.find((c) => c.method === 'PATCH')!.body)).toEqual({ timezone: 'Asia/Tokyo' })
  })

  it('has no account block; on a phone a Back link comes first and Sign out is the last row', () => {
    renderPage()
    expect(screen.queryByRole('heading', { name: 'Account' })).toBeNull()
    expect(screen.getByRole('link', { name: 'Back to projects' })).toBeInTheDocument()
    expect(screen.getAllByRole('button').at(-1)).toHaveTextContent('Sign out')
  })

  it('has neither Back nor Sign out where the header and the sidebar exist', () => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: true,
      media: query,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    }))
    renderPage()
    expect(screen.queryByRole('link', { name: 'Back to projects' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Sign out' })).toBeNull()
  })
})
