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

  it('asks first, naming what is lost, and deletes nothing until confirmed', async () => {
    const calls: string[] = []
    vi.stubGlobal('fetch', async (request: Request) => {
      calls.push(request.method)
      return new Response(null, { status: 204 })
    })
    renderSection()
    await userEvent.click(screen.getByRole('button', { name: 'Delete account' }))
    const dialog = screen.getByRole('dialog', { name: 'Delete account?' })
    expect(dialog).toHaveTextContent('your projects and pins')
    expect(dialog).toHaveTextContent('export it first')
    expect(calls).toEqual([])
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(calls).toEqual([])
  })

  it('deletes the account with the CSRF header and signs the user out of the app', async () => {
    document.cookie = 'XSRF-TOKEN=abc'
    const seen: { method: string; csrf: string | null }[] = []
    vi.stubGlobal('fetch', async (request: Request) => {
      seen.push({ method: request.method, csrf: request.headers.get('X-XSRF-TOKEN') })
      return new Response(null, { status: 204 })
    })
    const client = renderSection()
    await userEvent.click(screen.getByRole('button', { name: 'Delete account' }))
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete account' }))
    await waitFor(() => expect(client.getQueryData(ME_KEY)).toBeNull())
    expect(seen).toEqual([{ method: 'DELETE', csrf: 'abc' }])
  })

  it('keeps the dialog open with the reason when the deletion fails', async () => {
    vi.stubGlobal('fetch', async () => json({ code: 'unknown', status: 500 }, 500))
    const client = renderSection()
    await userEvent.click(screen.getByRole('button', { name: 'Delete account' }))
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete account' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Something went wrong')
    expect(client.getQueryData(ME_KEY)).not.toBeNull()
  })
})
