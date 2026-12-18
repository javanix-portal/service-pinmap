import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { components } from '../../api/schema'
import { PROJECT, TRIP_CONNECTIONS, TRIP_PINS } from '../../test/trip'
import { ProjectView } from './ProjectView'

type MapProps = Parameters<typeof import('../map/MapView').MapView>[0]
type ProjectWithPins = components['schemas']['ProjectWithPins']

// the map needs WebGL: its props are captured so a test can do what a click, a drag or a right click on it would
let map: MapProps
vi.mock('../map/MapView', () => ({
  MapView: (props: MapProps) => {
    map = props
    return <div data-testid="map" />
  },
}))

// the sample trip: Budapest - Bilbao - Gorliz, Budapest - Barcelona - Arenys - Cadaques, and a lone Paris
const data = (role: 'OWNER' | 'VIEWER' = 'OWNER'): ProjectWithPins => ({
  project: {
    id: PROJECT,
    name: 'Spain trip',
    color: 'red',
    role,
    shared: false,
    pinCount: TRIP_PINS.length,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
  },
  pins: TRIP_PINS,
  connections: TRIP_CONNECTIONS,
})

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

let calls: { method: string; path: string; body: unknown }[]
beforeEach(() => {
  calls = []
  localStorage.clear() // the one-time hints start again in every test
  vi.stubGlobal('fetch', async (request: Request) => {
    const path = new URL(request.url).pathname
    const text = await request.clone().text()
    calls.push({ method: request.method, path, body: text ? JSON.parse(text) : undefined })
    if (request.method === 'DELETE') return new Response(null, { status: 204 })
    if (request.method === 'GET') return json([])
    return json({ ...(JSON.parse(text) as object), id: path.split('/').pop(), projectId: PROJECT, createdAt: 'x' })
  })
})

function renderView(role: 'OWNER' | 'VIEWER' = 'OWNER', project: ProjectWithPins = data(role)) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <ProjectView data={project} readOnly={role === 'VIEWER'} />
    </QueryClientProvider>,
  )
}

const pinPath = (id: string) => `/api/v1/projects/${PROJECT}/pins/${id}`
const connectionPath = (id: string) => `/api/v1/projects/${PROJECT}/connections/${id}`
const puts = () => calls.filter((c) => c.method === 'PUT')
const deletes = () => calls.filter((c) => c.method === 'DELETE')
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/

describe('the project screen', () => {
  it('has the map and no side panel: no pin list, no details, no connect or edit buttons', () => {
    renderView()
    expect(screen.getByTestId('map')).toBeInTheDocument()
    expect(screen.queryByRole('complementary')).toBeNull()
    expect(screen.queryByRole('button', { name: /connect from|disconnect|pin details/i })).toBeNull()
  })

  it('gives the map the colour of the project, the pins as flags with their names and the connections', () => {
    renderView()
    expect(map.color).toBe('red')
    expect(map.pins?.map((p) => p.name)).toEqual([
      'Budapest',
      'Bilbao',
      'Gorliz',
      'Barcelona',
      'Arenys',
      'Cadaques',
      'Paris',
    ])
    expect(map.connections?.map((c) => c.id)).toEqual(['c1', 'c2', 'c3', 'c4', 'c5'])
    expect(map.connections?.[0]).toEqual({ id: 'c1', pinAId: 'budapest', pinBId: 'bilbao', transport: 'PLANE' })
    expect(map.editable).toBe(true)
  })

  it('has no top bar where the side navigation shows the project, but keeps Add pin', () => {
    const client = new QueryClient()
    render(
      <QueryClientProvider client={client}>
        <ProjectView data={data()} readOnly={false} topBar={false} />
      </QueryClientProvider>,
    )
    expect(screen.queryByRole('heading', { name: 'Spain trip' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Project menu' })).toBeNull()
    expect(screen.getByRole('button', { name: /add pin/i })).toBeInTheDocument()
  })

  it('keeps in the top bar the name, the project menu and Add pin, with nothing else to edit', () => {
    renderView()
    expect(screen.getByRole('heading', { name: 'Spain trip' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Project menu' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /add pin/i })).toBeInTheDocument()
  })

  it('lets a thread end on any other pin that it is not connected to yet, loops included', () => {
    renderView()
    expect([...map.targetsFor!('paris')].sort()).toEqual([
      'arenys',
      'barcelona',
      'bilbao',
      'budapest',
      'cadaques',
      'gorliz',
    ])
    // Gorliz is a pin with a connection already, and may still reach Arenys, which has two
    expect(map.targetsFor!('gorliz').has('arenys')).toBe(true)
    expect(map.targetsFor!('gorliz').has('bilbao')).toBe(false)
    // the end of the trip back to its start closes a loop
    expect(map.targetsFor!('cadaques').has('budapest')).toBe(true)
  })
})

describe('adding a pin', () => {
  it('on a spot without a city asks for a label, and sends a pin with only a place: no country, no origin', async () => {
    renderView()
    act(() => map.onMapClick!(36.12, -5.35, { x: 50, y: 60, width: 800, height: 600 }))
    await userEvent.click(await screen.findByRole('button', { name: 'Add pin here' }))
    const dialog = await screen.findByRole('dialog', { name: 'Add pin' })
    await userEvent.click(await within(dialog).findByRole('button', { name: 'Use this point' }))
    const labelDialog = await screen.findByRole('dialog', { name: 'Pin without a city' })
    expect(within(labelDialog).getByRole('button', { name: 'Add pin' })).toBeDisabled()
    await userEvent.type(within(labelDialog).getByRole('textbox', { name: 'Label' }), 'Anchorage')
    await userEvent.click(within(labelDialog).getByRole('button', { name: 'Add pin' }))
    await waitFor(() => expect(puts()).toHaveLength(1))
    const [put] = puts()
    expect(put!.path).toMatch(new RegExp(`^${pinPath('')}[0-9a-f-]{36}$`))
    expect(put!.body).toEqual({ place: { name: 'Anchorage', lat: 36.12, lon: -5.35 } })
  })
})

describe('connecting by dragging', () => {
  it('names the two pins in the mode choice, and still asks how the user travelled', async () => {
    renderView()
    act(() => map.onConnect!('paris', 'budapest', { x: 50, y: 60 }))
    const dialog = await screen.findByRole('dialog', { name: 'Paris – Budapest' })
    expect(dialog).toHaveTextContent('How did you travel?')
  })

  it('asks for the mode where the thread was dropped, and creates a connection between the two pins', async () => {
    renderView()
    act(() => map.onConnect!('paris', 'budapest', { x: 50, y: 60 }))
    expect(await screen.findByRole('dialog', { name: 'Paris – Budapest' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Bus' }))
    await waitFor(() => expect(puts()).toHaveLength(1))
    const [put] = puts()
    // a connection of its own, with a client-generated id; it has no direction, the pins are just its two ends
    expect(put!.path.startsWith(connectionPath(''))).toBe(true)
    expect(put!.path.slice(connectionPath('').length)).toMatch(UUID)
    expect(put!.body).toEqual({ pinAId: 'paris', pinBId: 'budapest', transport: 'BUS' })
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Paris – Budapest' })).toBeNull())
  })

  it('connects pins that already have connections: Gorliz to Cadaques', async () => {
    renderView()
    act(() => map.onConnect!('gorliz', 'cadaques', { x: 50, y: 60 }))
    await userEvent.click(await screen.findByRole('button', { name: 'Train' }))
    await waitFor(() => expect(puts()).toHaveLength(1))
    expect(puts()[0]!.body).toEqual({ pinAId: 'gorliz', pinBId: 'cadaques', transport: 'TRAIN' })
  })

  it('creates nothing when the popover is cancelled with Escape', async () => {
    renderView()
    act(() => map.onConnect!('paris', 'budapest', { x: 50, y: 60 }))
    await screen.findByRole('dialog', { name: 'Paris – Budapest' })
    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Paris – Budapest' })).toBeNull())
    expect(puts()).toHaveLength(0)
  })

  it('says so when the server finds the pins already connected', async () => {
    vi.stubGlobal('fetch', async () => json({ title: 'Conflict', status: 409, code: 'connection_exists' }, 409))
    renderView()
    act(() => map.onConnect!('paris', 'budapest', { x: 50, y: 60 }))
    await userEvent.click(await screen.findByRole('button', { name: 'Car' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('These two pins are already connected.')
  })
})

describe('viewing a connection', () => {
  it('shows a card with the names of the two pins and the current mode', async () => {
    renderView()
    act(() => map.onLegClick!('c2', { x: 10, y: 10 }))
    const card = await screen.findByRole('dialog', { name: 'Bilbao – Gorliz' })
    expect(card).toHaveTextContent('Bilbao – Gorliz')
    expect(card).toHaveTextContent('Train')
  })

  it('only shows: a press never changes the mode or deletes (that is the context menu)', async () => {
    renderView()
    act(() => map.onLegClick!('c2', { x: 10, y: 10 }))
    const card = await screen.findByRole('dialog', { name: 'Bilbao – Gorliz' })
    expect(within(card).queryAllByRole('button')).toHaveLength(0)
    expect(within(card).queryByRole('radio')).toBeNull()
    expect(puts()).toHaveLength(0)
    expect(deletes()).toHaveLength(0)
  })
})

describe('the context menu', () => {
  it('has Transport and Delete connection for a connection; Transport lists the modes, the current one marked', async () => {
    renderView()
    act(() => map.onLegMenu!('c2', { x: 5, y: 5 }))
    const menu = await screen.findByRole('menu')
    expect(
      within(menu)
        .getAllByRole('menuitem')
        .map((i) => i.textContent),
    ).toEqual(['Transport▸', 'Delete connection'])
    await userEvent.click(screen.getByRole('menuitem', { name: /Transport/ }))
    expect(screen.getByRole('menuitemradio', { name: 'Train' })).toHaveAttribute('aria-checked', 'true')
    await userEvent.click(screen.getByRole('menuitemradio', { name: 'Bus' }))
    await waitFor(() => expect(puts()).toHaveLength(1))
    expect(puts()[0]).toMatchObject({ path: connectionPath('c2'), body: { transport: 'BUS' } })
  })

  it('deletes a connection at once, with no confirmation, and keeps the pins', async () => {
    renderView()
    act(() => map.onLegMenu!('c2', { x: 5, y: 5 }))
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Delete connection' }))
    await waitFor(() => expect(deletes()).toHaveLength(1))
    expect(deletes()[0]!.path).toBe(connectionPath('c2'))
    expect(screen.queryByRole('dialog', { name: /delete/i })).toBeNull()
  })

  it('deletes a pin with one connection after a confirmation (the server removes its connection with it)', async () => {
    renderView()
    act(() => map.onPinMenu!('gorliz', { x: 5, y: 5 }))
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Delete pin' }))
    expect(await screen.findByRole('dialog', { name: 'Delete Gorliz?' })).toBeInTheDocument()
    expect(deletes()).toHaveLength(0)
    await userEvent.click(screen.getByRole('button', { name: 'Delete' }))
    await waitFor(() => expect(deletes()).toHaveLength(1))
    expect(deletes()[0]!.path).toBe(pinPath('gorliz'))
  })

  it('deletes a pin with no connection', async () => {
    renderView()
    act(() => map.onPinMenu!('paris', { x: 5, y: 5 }))
    const item = await screen.findByRole('menuitem', { name: 'Delete pin' })
    expect(item).not.toHaveAttribute('aria-disabled', 'true')
    await userEvent.click(item)
    expect(await screen.findByRole('dialog', { name: 'Delete Paris?' })).toBeInTheDocument()
  })

  it('keeps Delete disabled, with a hint, for a connecting pin (two or more connections)', async () => {
    renderView()
    act(() => map.onPinMenu!('budapest', { x: 5, y: 5 }))
    const item = await screen.findByRole('menuitem', { name: 'Delete pin' })
    expect(item).toHaveAttribute('aria-disabled', 'true')
    expect(
      screen.getByText('This pin joins several connections. Remove its connections until at most one is left.'),
    ).toBeInTheDocument()
    await userEvent.click(item)
    expect(screen.queryByRole('dialog', { name: /delete/i })).toBeNull()
    expect(calls).toHaveLength(0)
  })

  it('shows the translated message when the server refuses to delete a connecting pin', async () => {
    vi.stubGlobal('fetch', async () => json({ title: 'Conflict', status: 409, code: 'pin_has_connections' }, 409))
    renderView()
    act(() => map.onPinMenu!('gorliz', { x: 5, y: 5 }))
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Delete pin' }))
    // the message is in the dialog and, as a banner, over the map: the dialog is the one under test
    const dialog = await screen.findByRole('dialog', { name: 'Delete Gorliz?' })
    await userEvent.click(within(dialog).getByRole('button', { name: 'Delete' }))
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Remove them until at most one is left.')
  })

  it('is not there for a viewer', () => {
    renderView('VIEWER')
    expect(map.editable).toBe(false)
    expect(map.onPinMenu).toBeDefined()
    act(() => map.onPinMenu!('gorliz', { x: 5, y: 5 }))
    expect(screen.queryByRole('menu')).toBeNull()
  })
})

describe('the Delete key', () => {
  it('removes the selected connection', async () => {
    renderView()
    act(() => map.onLegMenu!('c5', { x: 5, y: 5 }))
    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('menu')).toBeNull())
    await userEvent.keyboard('{Delete}')
    await waitFor(() => expect(deletes()).toHaveLength(1))
    expect(deletes()[0]!.path).toBe(connectionPath('c5'))
  })

  it('asks before deleting a selected pin that can go, and does nothing for a connecting pin', async () => {
    renderView()
    act(() => map.onPinClick!('budapest', { x: 5, y: 5 }))
    await userEvent.keyboard('{Delete}')
    expect(screen.queryByRole('dialog', { name: /delete/i })).toBeNull()
    act(() => map.onPinClick!('paris', { x: 5, y: 5 }))
    await userEvent.keyboard('{Delete}')
    expect(await screen.findByRole('dialog', { name: 'Delete Paris?' })).toBeInTheDocument()
    expect(calls).toHaveLength(0)
  })

  it('does nothing with no selection', async () => {
    renderView()
    await userEvent.keyboard('{Delete}')
    expect(calls).toHaveLength(0)
  })
})

describe('empty and first-use states', () => {
  const empty = (): ProjectWithPins => ({ ...data(), pins: [], connections: [] })

  it('tells the owner of an empty project how to start', () => {
    renderView('OWNER', empty())
    expect(screen.getByText(/Tap the map or press "Add pin"/)).toBeInTheDocument()
  })

  it('asks the map for the Fit to project control, and shows no empty hint when there are pins', () => {
    renderView()
    expect(map.fitControl).toBe(true)
    expect(screen.queryByText(/Tap the map or press "Add pin"/)).toBeNull()
  })

  it('explains dragging from a flag and the long press the first time a pin is selected, and not again', async () => {
    const first = renderView()
    act(() => map.onPinClick!('paris', { x: 5, y: 5 }))
    expect(await screen.findByText(/Drag from a flag to another pin/)).toBeInTheDocument()
    first.unmount()
    renderView()
    act(() => map.onPinClick!('paris', { x: 5, y: 5 }))
    expect(screen.queryByText(/Drag from a flag to another pin/)).toBeNull()
  })

  it('has the top bar before the map in the tab order', () => {
    renderView()
    const heading = screen.getByRole('heading', { name: 'Spain trip' })
    const mapElement = screen.getByTestId('map')
    expect(heading.compareDocumentPosition(mapElement) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    const add = screen.getByRole('button', { name: /add pin/i })
    expect(add.compareDocumentPosition(mapElement) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })
})

describe('a press on the map', () => {
  it('first clears a selection and shows no chip; with nothing selected it shows the chip', async () => {
    renderView()
    act(() => map.onPinClick!('paris', { x: 5, y: 5 }))
    expect(map.selectedPinId).toBe('paris')
    act(() => map.onMapClick!(10, 10, { x: 50, y: 60, width: 800, height: 600 }))
    expect(map.selectedPinId).toBeNull()
    expect(screen.queryByRole('button', { name: 'Add pin here' })).toBeNull()
    act(() => map.onMapClick!(10, 10, { x: 50, y: 60, width: 800, height: 600 }))
    expect(await screen.findByRole('button', { name: 'Add pin here' })).toBeInTheDocument()
  })

  it('opens the menu of a pin that is pressed a second time (the way to it on a touch screen)', async () => {
    renderView()
    act(() => map.onPinClick!('paris', { x: 5, y: 5 }))
    expect(screen.queryByRole('menu')).toBeNull()
    act(() => map.onPinClick!('paris', { x: 5, y: 5 }))
    const menu = await screen.findByRole('menu')
    expect(within(menu).getByRole('menuitem', { name: 'Connect to…' })).toBeInTheDocument()
    expect(within(menu).getByRole('menuitem', { name: 'Delete pin' })).toBeInTheDocument()
  })
})

describe('connecting from the list ("Connect to…")', () => {
  async function startFromParis() {
    act(() => map.onPinMenu!('paris', { x: 5, y: 5 }))
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Connect to…' }))
    return screen.findByRole('dialog', { name: 'Connect "Paris" to…' })
  }

  it('lists the pins that can take the connection, not the pin itself, and does not use the map', async () => {
    renderView()
    const dialog = await startFromParis()
    const names = within(dialog)
      .getAllByRole('button')
      .map((b) => b.textContent)
    expect(names.some((n) => n?.startsWith('Gorliz'))).toBe(true)
    expect(names.some((n) => n?.startsWith('Paris'))).toBe(false)
    expect(screen.queryByRole('menu')).toBeNull()
  })

  it('narrows the list as the user types', async () => {
    renderView()
    const dialog = await startFromParis()
    await userEvent.type(within(dialog).getByRole('searchbox'), 'cad')
    expect(within(dialog).getByRole('button', { name: /Cadaqu/ })).toBeInTheDocument()
    expect(within(dialog).queryByRole('button', { name: /Gorliz/ })).toBeNull()
    await userEvent.type(within(dialog).getByRole('searchbox'), 'zzz')
    expect(within(dialog).getByText('No pin matches.')).toBeInTheDocument()
  })

  it('creates the connection with the transport chosen after picking the other pin', async () => {
    renderView()
    const dialog = await startFromParis()
    await userEvent.click(within(dialog).getByRole('button', { name: /Gorliz/ }))
    await userEvent.click(await screen.findByRole('button', { name: 'Car' }))
    await waitFor(() => expect(puts()).toHaveLength(1))
    expect(puts()[0]!.body).toEqual({ pinAId: 'paris', pinBId: 'gorliz', transport: 'CAR' })
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  })

  it('is cancelled by Cancel and creates nothing', async () => {
    renderView()
    const dialog = await startFromParis()
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(calls).toHaveLength(0)
  })

  it('is disabled, with the reason, for a pin that is already connected to every other pin', async () => {
    const two: ProjectWithPins = {
      ...data(),
      pins: TRIP_PINS.filter((p) => p.id === 'budapest' || p.id === 'bilbao'),
      connections: TRIP_CONNECTIONS.filter((c) => c.id === 'c1'),
    }
    renderView('OWNER', two)
    act(() => map.onPinMenu!('budapest', { x: 5, y: 5 }))
    const item = await screen.findByRole('menuitem', { name: 'Connect to…' })
    expect(item).toHaveAttribute('aria-disabled', 'true')
    expect(screen.getByText('Every other pin is already connected to this one.')).toBeInTheDocument()
  })
})

describe('keys', () => {
  it('says why when Delete cannot act on a connecting pin, and deletes nothing', async () => {
    renderView()
    act(() => map.onPinClick!('budapest', { x: 5, y: 5 }))
    await userEvent.keyboard('{Delete}')
    expect(await screen.findByText(/Remove its connections until at most one is left/)).toBeInTheDocument()
    expect(deletes()).toHaveLength(0)
  })

  it('opens the menu of the selected item with Enter when the map has the focus', async () => {
    renderView()
    act(() => map.onLegClick!('c2', { x: 10, y: 10 }))
    await userEvent.keyboard('{Escape}') // the card
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Bilbao – Gorliz' })).toBeNull())
    await userEvent.keyboard('{Enter}')
    expect(await screen.findByRole('menu')).toBeInTheDocument()
  })
})

describe('undo', () => {
  it('offers Undo after a connection is deleted, and puts it back with the same id, pins and mode', async () => {
    renderView()
    act(() => map.onLegMenu!('c2', { x: 5, y: 5 }))
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Delete connection' }))
    expect(await screen.findByText('Connection deleted')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Undo' }))
    await waitFor(() => expect(puts()).toHaveLength(1))
    expect(puts()[0]).toMatchObject({
      path: connectionPath('c2'),
      body: { pinAId: 'bilbao', pinBId: 'gorliz', transport: 'TRAIN' },
    })
  })

  it('says in the confirmation that the connection goes with a pin, then offers Undo for the pin and its connection', async () => {
    renderView()
    act(() => map.onPinMenu!('gorliz', { x: 5, y: 5 }))
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Delete pin' }))
    const dialog = await screen.findByRole('dialog', { name: 'Delete Gorliz?' })
    expect(dialog).toHaveTextContent('Bilbao')
    expect(dialog).toHaveTextContent('connection')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Delete' }))
    expect(await screen.findByText('Pin deleted')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Undo' }))
    await waitFor(() => expect(puts()).toHaveLength(2))
    expect(puts().map((c) => c.path)).toEqual([pinPath('gorliz'), connectionPath('c2')])
    expect(puts()[0]!.body).toEqual({ place: TRIP_PINS.find((p) => p.id === 'gorliz')!.place })
  })

  it('says only that the pin goes when it has no connection', async () => {
    renderView()
    act(() => map.onPinMenu!('paris', { x: 5, y: 5 }))
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Delete pin' }))
    expect(await screen.findByRole('dialog', { name: 'Delete Paris?' })).toHaveTextContent('The pin is deleted.')
  })
})

describe('messages about a failed edit', () => {
  it('shows the error as a message that can be dismissed', async () => {
    vi.stubGlobal('fetch', async () => json({ title: 'Conflict', status: 409, code: 'connection_exists' }, 409))
    renderView()
    act(() => map.onConnect!('paris', 'budapest', { x: 50, y: 60 }))
    await userEvent.click(await screen.findByRole('button', { name: 'Car' }))
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('already connected')
    await userEvent.click(within(alert).getByRole('button', { name: 'Dismiss' }))
    await waitFor(() => expect(screen.queryByRole('alert')).toBeNull())
  })

  it('goes away by itself after a few seconds', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    try {
      vi.stubGlobal('fetch', async () => json({ title: 'Conflict', status: 409, code: 'connection_exists' }, 409))
      renderView()
      act(() => map.onConnect!('paris', 'budapest', { x: 50, y: 60 }))
      await userEvent.click(await screen.findByRole('button', { name: 'Car' }))
      await screen.findByRole('alert')
      await act(async () => {
        await vi.advanceTimersByTimeAsync(9000)
      })
      expect(screen.queryByRole('alert')).toBeNull()
    } finally {
      vi.useRealTimers()
    }
  })
})

describe('a new pin', () => {
  it('is brought into view: the map is asked to reveal it', async () => {
    renderView()
    act(() => map.onMapClick!(36.12, -5.35, { x: 50, y: 60, width: 800, height: 600 }))
    // nothing is selected, so the first press shows the chip
    await userEvent.click(await screen.findByRole('button', { name: 'Add pin here' }))
    const dialog = await screen.findByRole('dialog', { name: 'Add pin' })
    await userEvent.click(await within(dialog).findByRole('button', { name: 'Use this point' }))
    const labelDialog = await screen.findByRole('dialog', { name: 'Pin without a city' })
    await userEvent.type(within(labelDialog).getByRole('textbox', { name: 'Label' }), 'Anchorage')
    await userEvent.click(within(labelDialog).getByRole('button', { name: 'Add pin' }))
    await waitFor(() => expect(map.revealPinId).toMatch(/^[0-9a-f-]{36}$/))
  })
})
