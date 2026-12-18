import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { ProjectsPage } from './ProjectsPage'
import type { Project } from './queries'

const project = (id: string, name: string, shared: boolean): Project => ({
  id,
  name,
  color: 'teal',
  role: 'OWNER',
  shared,
  pinCount: 2,
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-01T00:00:00Z',
})

function renderPage(list: Project[]) {
  vi.stubGlobal(
    'fetch',
    async () => new Response(JSON.stringify(list), { status: 200, headers: { 'Content-Type': 'application/json' } }),
  )
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <ProjectsPage />
    </QueryClientProvider>,
  )
}

describe('the projects list', () => {
  it('marks a shared project with the Shared badge and a private one with nothing', async () => {
    renderPage([
      project('11111111-1111-4111-8111-111111111111', 'Open trip', true),
      project('22222222-2222-4222-8222-222222222222', 'Closed trip', false),
    ])
    const open = (await screen.findByText('Open trip')).closest('li')!
    const closed = screen.getByText('Closed trip').closest('li')!
    const badge = within(open).getByText('Shared')
    expect(badge).toBeInTheDocument()
    expect(badge.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true')
    expect(within(closed).queryByText('Shared')).toBeNull()
  })
})
