import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { ME_KEY } from '../identity/queries'
import { DataSection, exportFileName } from './DataSection'

const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...headers } })

function renderSection() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  client.setQueryData(ME_KEY, { id: 'u', displayName: 'Ann' })
  render(
    <QueryClientProvider client={client}>
      <DataSection />
    </QueryClientProvider>,
  )
  return client
}

describe('exportFileName', () => {
  it('takes the name the server gives, quoted or not, else a plain one', () => {
    expect(exportFileName('attachment; filename="pinmap-2026-12-04.json"')).toBe('pinmap-2026-12-04.json')
    expect(exportFileName('attachment; filename=export.json')).toBe('export.json')
    expect(exportFileName(null)).toBe('pinmap-export.json')
  })
})

describe('the data section of Settings', () => {
  it('offers Export my data and Delete account', () => {
    renderSection()
    expect(screen.getByRole('button', { name: 'Export my data' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Delete account' })).toBeInTheDocument()
  })

  it('draws Delete account in the danger colour and Export my data in the normal one', () => {
    renderSection()
    // the widgets package draws the rows: a bold danger row for the irreversible action, an accent row for the export
    expect(screen.getByRole('button', { name: 'Delete account' }).className).toContain('pw-saction--danger')
    expect(screen.getByRole('button', { name: 'Export my data' }).className).not.toContain('danger')
  })

  it('shows that the export is working and ignores a second press until it is done', async () => {
    let finish!: () => void
    const calls: string[] = []
    vi.stubGlobal('fetch', async (request: Request) => {
      calls.push(request.method)
      await new Promise<void>((resolve) => (finish = resolve))
      return json({ projects: [] }, 200, { 'Content-Disposition': 'attachment; filename="x.json"' })
    })
    Object.assign(URL, { createObjectURL: vi.fn(() => 'blob:x'), revokeObjectURL: vi.fn() })
    const clicked: string[] = []
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      clicked.push(this.download)
    })
    renderSection()
    await userEvent.click(screen.getByRole('button', { name: 'Export my data' }))
    const busy = await screen.findByRole('button', { name: 'Preparing…' })
    expect(busy).toBeDisabled()
    await userEvent.click(busy)
    finish()
    await waitFor(() => expect(clicked).toEqual(['x.json']))
    expect(calls).toEqual(['GET'])
    expect(await screen.findByRole('button', { name: 'Export my data' })).toBeEnabled()
  })

  it('downloads the export under the name the server gave', async () => {
    const calls: string[] = []
    vi.stubGlobal('fetch', async (request: Request) => {
      calls.push(`${request.method} ${new URL(request.url).pathname}`)
      return json({ projects: [] }, 200, { 'Content-Disposition': 'attachment; filename="pinmap-export-1.json"' })
    })
    const create = vi.fn(() => 'blob:x')
    Object.assign(URL, { createObjectURL: create, revokeObjectURL: vi.fn() })
    const clicked: string[] = []
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      clicked.push(this.download)
    })
    renderSection()
    await userEvent.click(screen.getByRole('button', { name: 'Export my data' }))
    await waitFor(() => expect(clicked).toEqual(['pinmap-export-1.json']))
    expect(calls).toEqual(['GET /api/v1/me/export'])
  })

  it('says so when the export fails', async () => {
    vi.stubGlobal('fetch', async () => json({ code: 'unauthorized', status: 401 }, 401))
    renderSection()
    await userEvent.click(screen.getByRole('button', { name: 'Export my data' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Your session has ended')
  })

  function stubLocation() {
    const assign = vi.fn()
    vi.stubGlobal('location', { ...window.location, assign })
    return assign
  }

  it('asks first, says the deletion covers the whole portal and the export only this app, and leaves nothing until confirmed', async () => {
    const calls: string[] = []
    vi.stubGlobal('fetch', async (request: Request) => {
      calls.push(request.method)
      return new Response(null, { status: 204 })
    })
    renderSection()
    await userEvent.click(screen.getByRole('button', { name: 'Delete account' }))
    const dialog = screen.getByRole('dialog', { name: 'Delete account?' })
    expect(dialog).toHaveTextContent('whole Javanix portal (RWX, Skill Tree and Pin-map)')
    expect(dialog).toHaveTextContent('cannot be undone')
    expect(dialog).toHaveTextContent('Export my data covers only Pin-map')
    expect(dialog).toHaveTextContent('export each app you use before deleting')
    expect(dialog).toHaveTextContent('right after you confirm, then you are taken to the portal page')
    expect(calls).toEqual([])
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(calls).toEqual([])
  })

  async function confirmDelete() {
    await userEvent.click(screen.getByRole('button', { name: 'Delete account' }))
    const confirm = within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete account' })
    await userEvent.click(confirm)
    return confirm
  }

  it('on confirm posts /account/delete with the CSRF header, goes to the redirect and stays busy', async () => {
    document.cookie = 'XSRF-TOKEN=tok123'
    const assign = stubLocation()
    const calls: { method: string; url: string; csrf: string | null; credentials: string | undefined }[] = []
    vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
      calls.push({
        method: init.method ?? 'GET',
        url,
        csrf: new Headers(init.headers).get('X-XSRF-TOKEN'),
        credentials: init.credentials,
      })
      return json({ redirect: 'https://portal.example/goodbye' })
    })
    const client = renderSection()
    const confirm = await confirmDelete()
    await waitFor(() => expect(assign).toHaveBeenCalledWith('https://portal.example/goodbye'))
    // a second tap does nothing; the dialog stays open and busy
    await userEvent.click(confirm)
    expect(assign).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    expect(calls).toEqual([{ method: 'POST', url: '/account/delete', csrf: 'tok123', credentials: 'same-origin' }])
    // the page unloads: no flash of the sign-in screen first
    expect(client.getQueryData(ME_KEY)).not.toBeNull()
  })

  it('goes to / when the redirect is null or not a safe address', async () => {
    for (const body of [{ redirect: null }, { redirect: 'javascript:alert(1)' }, { redirect: '//evil.example' }]) {
      const assign = stubLocation()
      vi.stubGlobal('fetch', async () => json(body))
      const { unmount } = render(
        <QueryClientProvider client={new QueryClient()}>
          <DataSection />
        </QueryClientProvider>,
      )
      await confirmDelete()
      await waitFor(() => expect(assign).toHaveBeenCalledWith('/'))
      unmount()
    }
  })

  it('keeps the dialog open with an error when nothing was deleted, and allows a retry', async () => {
    const assign = stubLocation()
    let calls = 0
    vi.stubGlobal('fetch', async () => {
      calls++
      return calls === 1 ? json({ error: 'idp_unreachable' }, 502) : json({ redirect: null })
    })
    renderSection()
    const confirm = await confirmDelete()
    expect(await screen.findByText('Could not delete the account. Nothing was deleted; try again.')).toBeInTheDocument()
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    expect(assign).not.toHaveBeenCalled()
    expect(confirm).toBeEnabled()
    await userEvent.click(confirm)
    await waitFor(() => expect(assign).toHaveBeenCalledWith('/'))
    expect(calls).toBe(2)
  })

  it('treats a network failure as nothing deleted', async () => {
    stubLocation()
    vi.stubGlobal('fetch', async () => {
      throw new TypeError('Failed to fetch')
    })
    renderSection()
    await confirmDelete()
    expect(await screen.findByText(/Nothing was deleted; try again/)).toBeInTheDocument()
  })

  it('sends one request for a double tap while in flight', async () => {
    stubLocation()
    let calls = 0
    vi.stubGlobal('fetch', async () => {
      calls++
      return new Promise<Response>(() => {})
    })
    renderSection()
    const confirm = await confirmDelete()
    await userEvent.click(confirm)
    await userEvent.click(confirm)
    expect(calls).toBe(1)
  })
})
