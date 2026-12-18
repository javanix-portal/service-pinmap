import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { LocaleProvider, type Locale } from '../../i18n'
import { AccountMenu } from './AccountMenu'

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

function server() {
  const calls: { method: string; path: string; body: string }[] = []
  vi.stubGlobal('fetch', async (request: Request) => {
    const path = new URL(request.url).pathname
    calls.push({ method: request.method, path, body: await request.clone().text() })
    if (path === '/api/v1/settings') return json({ userId: 'u', timezone: 'UTC', locale: 'ru' })
    return json({ code: 'unknown' }, 500)
  })
  return calls
}

function renderMenu(locale: Locale = 'en') {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <LocaleProvider locale={locale}>
        <AccountMenu />
      </LocaleProvider>
    </QueryClientProvider>,
  )
}

const open = () => userEvent.click(screen.getByRole('button', { name: 'Menu' }))

describe('AccountMenu', () => {
  it('is a labelled button, closed at first', () => {
    renderMenu()
    const button = screen.getByRole('button', { name: 'Menu' })
    expect(button).toHaveAttribute('aria-expanded', 'false')

    expect(screen.queryByText('Settings')).not.toBeInTheDocument()
  })

  it('offers Settings, the three languages and Sign out', async () => {
    renderMenu()
    await open()
    expect(screen.getByRole('button', { name: 'Menu' })).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByRole('button', { name: 'Settings' })).toBeInTheDocument()
    const languages = within(screen.getByRole('group', { name: 'Language' }))
    expect(languages.getAllByRole('button').map((b) => b.textContent)).toEqual(['English', 'Русский', 'Українська'])
    expect(screen.getByRole('button', { name: 'Sign out' })).toBeInTheDocument()
  })

  it('marks the current language', async () => {
    renderMenu('uk')
    await userEvent.click(screen.getByRole('button', { name: 'Меню' }))
    expect(screen.getByRole('button', { name: 'Українська' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'English' })).toHaveAttribute('aria-pressed', 'false')
  })

  it('closes on Escape and returns focus to the button', async () => {
    renderMenu()
    await open()
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.queryByRole('button', { name: 'Sign out' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Menu' })).toHaveFocus()
  })

  it('closes on a press elsewhere', async () => {
    renderMenu()
    await open()
    fireEvent.pointerDown(document.body)
    expect(screen.queryByRole('button', { name: 'Sign out' })).not.toBeInTheDocument()
  })

  it('goes to Settings and closes', async () => {
    renderMenu()
    await open()
    await userEvent.click(screen.getByRole('button', { name: 'Settings' }))
    expect(window.location.pathname).toBe('/settings')
    expect(screen.queryByRole('button', { name: 'Sign out' })).not.toBeInTheDocument()
  })

  it('saves the chosen language', async () => {
    const calls = server()
    renderMenu()
    await open()
    await userEvent.click(screen.getByRole('button', { name: 'Русский' }))
    await waitFor(() => expect(calls.some((c) => c.method === 'PATCH' && c.path === '/api/v1/settings')).toBe(true))
    expect(JSON.parse(calls.find((c) => c.method === 'PATCH')!.body)).toEqual({ locale: 'ru' })
  })

  it('signs out through the server and says so when it fails', async () => {
    const calls = server()
    renderMenu()
    await open()
    await userEvent.click(screen.getByRole('button', { name: 'Sign out' }))
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Could not sign out'))
    expect(calls.some((c) => c.method === 'POST' && c.path === '/api/v1/auth/logout')).toBe(true)
  })

  it('keeps the whole panel on a narrow screen when its button is near the left edge', async () => {
    // a phone of 360 px: the button of the projects screen stands at x 20..64, a right-aligned 256 px panel would start at -192
    Object.defineProperty(window, 'innerWidth', { value: 360, configurable: true })
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      return { left: 20, right: 64, top: 10, bottom: 54, width: 44, height: 44, x: 20, y: 10, toJSON: () => ({}) }
    })
    renderMenu()
    await open()
    const panel = screen.getByRole('button', { name: 'Settings' }).parentElement!
    const left = parseFloat(panel.style.left)
    const width = parseFloat(panel.style.width)
    expect(left).toBeGreaterThanOrEqual(0)
    expect(left + width).toBeLessThanOrEqual(360)
    vi.restoreAllMocks()
  })
})
