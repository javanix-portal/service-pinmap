import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { PROJECT } from '../../test/trip'
import { NewProjectDialog, ProjectMenu } from './ProjectMenu'
import type { Project } from './queries'

const project: Project = {
  id: PROJECT,
  name: 'Spain trip',
  color: 'teal',
  role: 'OWNER',
  shared: false,
  pinCount: 3,
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-01T00:00:00Z',
}

function renderWithClient(ui: React.ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>)
}

describe('the project menu', () => {
  it('names the colour of the project in words next to the item', () => {
    renderWithClient(<ProjectMenu project={project} onClose={() => {}} />)
    expect(screen.getByRole('button', { name: /Colour.*Teal/ })).toBeInTheDocument()
  })

  it('duplicates with a name that fits the limit of project names', async () => {
    const bodies: { name: string }[] = []
    vi.stubGlobal('fetch', async (request: Request) => {
      if (request.method === 'POST') bodies.push(JSON.parse(await request.clone().text()) as { name: string })
      return new Response(JSON.stringify({ ...project, id: 'new', name: 'x' }), {
        status: 201,
        headers: { 'Content-Type': 'application/json' },
      })
    })
    renderWithClient(<ProjectMenu project={{ ...project, name: 'y'.repeat(120) }} onClose={() => {}} />)
    await userEvent.click(screen.getByRole('button', { name: 'Duplicate' }))
    await vi.waitFor(() => expect(bodies).toHaveLength(1))
    expect(Array.from(bodies[0]!.name).length).toBeLessThanOrEqual(120)
  })
})

describe('the new project dialog', () => {
  it('has a name field and a Create button that waits for a name', () => {
    renderWithClient(<NewProjectDialog onClose={() => {}} />)
    expect(screen.getByRole('button', { name: 'Create' })).toBeDisabled()
  })
})
