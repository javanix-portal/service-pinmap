import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { Project } from '../projects/queries'
import { ProjectActions } from './ProjectActions'

const A = '11111111-1111-4111-8111-111111111111'
const project: Project = {
  id: A,
  name: 'Open trip',
  color: 'teal',
  role: 'OWNER',
  shared: false,
  pinCount: 2,
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-01T00:00:00Z',
}

let calls: { method: string; path: string }[]
function renderActions(projectId: string | null = A) {
  calls = []
  vi.stubGlobal('fetch', async (request: Request) => {
    const path = new URL(request.url).pathname
    calls.push({ method: request.method, path })
    const body = request.method === 'POST' ? { ...project, id: 'copy' } : [project]
    return new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } })
  })
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  render(
    <QueryClientProvider client={client}>
      <ProjectActions projectId={projectId} />
    </QueryClientProvider>,
  )
}

describe('the project actions in the header', () => {
  it('shows nothing for a page that is not a project', () => {
    renderActions(null)
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('has the project name as a button that drops a list of the actions right under it', async () => {
    renderActions()
    const button = await screen.findByRole('button', { name: 'Project actions: Open trip' })
    expect(button).toHaveTextContent('Open trip')
    expect(screen.queryByRole('menu')).toBeNull()
    await userEvent.click(button)
    const menu = screen.getByRole('menu')
    expect(
      within(menu)
        .getAllByRole('menuitem')
        .map((i) => i.textContent),
    ).toEqual(['Rename', 'Colour', 'Duplicate', 'Share', 'Delete project'])
  })

  it('closes on Escape and on a press outside', async () => {
    renderActions()
    await userEvent.click(await screen.findByRole('button', { name: /Project actions/ }))
    await userEvent.keyboard('{Escape}')
    expect(screen.queryByRole('menu')).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: /Project actions/ }))
    await userEvent.click(document.body)
    expect(screen.queryByRole('menu')).toBeNull()
  })

  it('opens the rename dialog for the project', async () => {
    renderActions()
    await userEvent.click(await screen.findByRole('button', { name: /Project actions/ }))
    await userEvent.click(screen.getByRole('menuitem', { name: 'Rename' }))
    expect(await screen.findByRole('dialog')).toHaveTextContent('Rename')
    expect(screen.getByRole('textbox')).toHaveValue('Open trip')
  })

  it('duplicates at once, with no dialog', async () => {
    renderActions()
    await userEvent.click(await screen.findByRole('button', { name: /Project actions/ }))
    await userEvent.click(screen.getByRole('menuitem', { name: 'Duplicate' }))
    await waitFor(() => expect(calls.some((c) => c.method === 'POST' && c.path.endsWith('/clone'))).toBe(true))
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('deletes only after a confirmation', async () => {
    renderActions()
    await userEvent.click(await screen.findByRole('button', { name: /Project actions/ }))
    await userEvent.click(screen.getByRole('menuitem', { name: 'Delete project' }))
    expect(calls.some((c) => c.method === 'DELETE')).toBe(false)
    await userEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Delete' }))
    await waitFor(() => expect(calls.some((c) => c.method === 'DELETE' && c.path.endsWith(A))).toBe(true))
  })
})
