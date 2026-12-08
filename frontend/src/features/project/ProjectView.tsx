import { useCallback, useEffect, useMemo, useReducer, useRef, useState, type ReactNode } from 'react'
import { errorKey } from '../../api/problems'
import { ConfirmDialog } from '@javanix-portal/widgets'
import { primaryClass } from '../../components/Section'
import { useT } from '../../i18n'
import { MapView } from '../map/MapView'
import type { MapConnection, MapPin, TransportMode } from '../map/mapData'
import { shade } from '../map/palette'
import { TransportIcon } from '../map/TransportIcon'
import { TRANSPORT_ORDER } from '../map/transportIcons'
import { newId } from '../projects/ids'
import { ProjectMenu } from '../projects/ProjectMenu'
import {
  useDeleteConnection,
  useDeletePin,
  useUpsertConnection,
  useUpsertPin,
  type ProjectWithPins,
} from '../projects/queries'
import { addHereReducer } from './addHere'
import { AddHereChip } from './AddHereChip'
import { AddPinDialog } from './AddPinDialog'
import { ContextMenu, type MenuEntry } from './ContextMenu'
import { connectionsOf, otherEnd, validTargets } from './graph'
import { takeHint } from './hints'
import { NoticeBar, useNotice } from './Notice'
import { deleteAction, deleteItem, type Target } from './menus'
import { ConnectionCard } from './ConnectionCard'
import { ConnectToDialog } from './ConnectToDialog'
import { ModePopover } from './ModePopover'
import type { Point } from './popoverPosition'
import type { Connection, Pin } from '../projects/queries'

/** What the Delete key acts on: the selected pin, or the selected connection. */
type Selection = Target | null

/** The small panel open over the map, if any. */
type Overlay =
  | { kind: 'create'; fromId: string; toId: string; at: Point }
  | { kind: 'edit'; connectionId: string; at: Point }
  | { kind: 'menu'; target: Target; at: Point; transportOpen?: boolean }
  | null

interface Props {
  data: ProjectWithPins
  /** A viewer of a shared link: no add, connect, edit or delete controls. */
  readOnly: boolean
  /**
   * The bar over the map with the way back, the name and the project menu. The signed-in owner has none where the side
   * navigation shows the project (its entry has the name and the "…" menu); phones and a shared view keep it.
   */
  topBar?: boolean
  /** Shown over the map next to the project name, for example the way back. */
  back?: ReactNode
  /** Called after the owner deleted the project from its menu. */
  onDeleted?: () => void
  /** Shown in the top bar after the project menu, for example the account menu on phones. */
  account?: ReactNode
}

const isTyping = (target: EventTarget | null) =>
  target instanceof HTMLElement &&
  (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))

/**
 * The project screen is the map: flags for the pins, one thread in the colour of the project for the connections.
 * Everything is done on the map (a tap adds a pin, a drag from the selected flag to any other pin connects them, a click
 * on a thread edits its mode, a right click or a long press opens the menu); the project menu in the top bar holds the
 * actions of the project. A connection has no direction; every edit is one idempotent request with a client-generated id.
 */
export function ProjectView({ data, readOnly, topBar = true, back, onDeleted, account }: Props) {
  const t = useT()
  const { project, pins, connections } = data
  const upsert = useUpsertPin(project.id)
  const remove = useDeletePin(project.id)
  const link = useUpsertConnection(project.id)
  const unlink = useDeleteConnection(project.id)
  const [selection, setSelection] = useState<Selection>(null)
  const [overlay, setOverlay] = useState<Overlay>(null)
  const [adding, setAdding] = useState<{ point: { lat: number; lon: number } | null } | null>(null)
  // a tap on the map only shows the "Add pin here" chip; the form opens when the chip is chosen
  const [chip, dispatchChip] = useReducer(addHereReducer, null)
  const dismissChip = useCallback(() => dispatchChip({ type: 'dismiss' }), [])
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [menu, setMenu] = useState(false)
  // "Connect to…": the pin the connection is made from while the other end is chosen in the list
  const [connecting, setConnecting] = useState<string | null>(null)
  // a pin that has just been added: the map brings it into view
  const [reveal, setReveal] = useState<string | null>(null)
  const { notice, show, dismiss } = useNotice()
  // where the last press on a pin or a connection was, for the menu that Enter opens
  const selectionAt = useRef<Point | null>(null)
  const closedAt = useRef(0)

  const mapPins: MapPin[] = useMemo(
    () =>
      pins.map((pin) => ({
        id: pin.id,
        name: pin.place.name,
        lat: pin.place.lat,
        lon: pin.place.lon,
      })),
    [pins],
  )
  const mapConnections: MapConnection[] = useMemo(
    () => connections.map(({ id, pinAId, pinBId, transport }) => ({ id, pinAId, pinBId, transport })),
    [connections],
  )
  const deleting = pins.find((p) => p.id === deletingId) ?? null
  const editing = overlay?.kind === 'edit' ? (connections.find((c) => c.id === overlay.connectionId) ?? null) : null
  const hex = shade(project.color)
  const nameOf = (pinId: string) => pins.find((p) => p.id === pinId)?.place.name ?? ''
  // an error of an edit is a message that goes away; the dialogs that have their own error line keep it
  const failure =
    [adding ? null : upsert, deletingId ? null : remove, connecting ? null : link, unlink].find((m) => m?.isError)
      ?.error ?? null
  useEffect(() => {
    if (failure == null) return
    show({ kind: 'error', text: t(errorKey(failure)) })
    if (!adding) upsert.reset()
    if (!deletingId) remove.reset()
    link.reset()
    unlink.reset()
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the mutations are new objects on every render; the error is what matters
  }, [failure])

  /** The first time a pin or a connection is selected the owner is told how to work with it. */
  function hint(kind: 'pin' | 'leg') {
    if (readOnly) return
    if (kind === 'leg' && !window.matchMedia?.('(pointer: coarse)').matches) return
    if (takeHint(`select-${kind}`)) show({ kind: 'hint', text: t(`hint.${kind}`) })
  }

  /** A new connection between two pins, with the mode chosen for it. It has no direction. */
  function connect(fromId: string, toId: string, transport: TransportMode) {
    link.mutate(
      { connectionId: newId(), input: { pinAId: fromId, pinBId: toId, transport } },
      { onSuccess: () => setOverlay(null) },
    )
  }

  /** Puts back what was just deleted with the same ids: the pin first, then the connection it had. */
  function restore(pin: Pin | null, connection: Connection | null) {
    void (async () => {
      if (pin) await upsert.mutateAsync({ pinId: pin.id, input: { place: pin.place } })
      if (connection)
        await link.mutateAsync({
          connectionId: connection.id,
          input: { pinAId: connection.pinAId, pinBId: connection.pinBId, transport: connection.transport },
        })
    })().catch(() => {
      // the failed request has already put its error on the screen through the mutation state
    })
  }

  /** Another mode for a connection: the same id and the same two pins. */
  function changeMode(connectionId: string, transport: TransportMode) {
    const connection = connections.find((c) => c.id === connectionId)
    if (!connection) return
    link.mutate(
      { connectionId, input: { pinAId: connection.pinAId, pinBId: connection.pinBId, transport } },
      { onSuccess: () => setOverlay(null) },
    )
  }

  function disconnect(connectionId: string) {
    const connection = connections.find((c) => c.id === connectionId) ?? null
    unlink.mutate(connectionId, {
      onSuccess: () => {
        setOverlay(null)
        setSelection((now) => (now?.kind === 'leg' && now.connectionId === connectionId ? null : now))
        // no confirmation for a connection (both pins stay), so it can be taken back
        show({
          kind: 'info',
          text: t('conn.deleted'),
          action: { label: t('common.undo'), run: () => restore(null, connection) },
        })
      },
    })
  }

  function closeOverlay() {
    link.reset()
    unlink.reset()
    closedAt.current = Date.now()
    setOverlay(null)
  }

  function startConnecting(pinId: string) {
    dismissChip()
    setOverlay(null)
    setSelection({ kind: 'pin', id: pinId })
    link.reset()
    setConnecting(pinId)
  }

  function run(action: ReturnType<typeof deleteAction>) {
    if (!action) return
    setOverlay(null)
    if (action.kind === 'disconnect') disconnect(action.connectionId)
    else setDeletingId(action.pinId)
  }

  // the Delete key does what the menu item does for the selection (and says why when it cannot); Enter opens its menu
  useEffect(() => {
    if (readOnly) return
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || isTyping(event.target)) return
      if (event.key !== 'Delete' && event.key !== 'Enter') return
      if (
        overlay ||
        deletingId ||
        adding ||
        menu ||
        connecting ||
        document.querySelector('[role="dialog"][aria-modal="true"]')
      )
        return
      if (!selection) return
      if (event.key === 'Delete') {
        event.preventDefault()
        const action = deleteAction(pins, connections, selection)
        if (action) return run(action)
        if (deleteItem(pins, connections, selection).blocked === 'connectingPin')
          show({ kind: 'info', text: t('ctx.deleteBlocked') })
        return
      }
      // Enter acts on the map only when nothing else has the focus: on a button it keeps pressing the button
      const target = event.target
      const onMap =
        target === document.body || (target instanceof HTMLElement && target.closest('[role="application"]'))
      if (!onMap || !selectionAt.current) return
      event.preventDefault()
      setOverlay({ kind: 'menu', target: selection, at: selectionAt.current })
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const menuEntries = (target: Target, transportOpen: boolean): MenuEntry[] => {
    const state = deleteItem(pins, connections, target)
    // a connection: "Transport" (opens the four modes below it, the current one marked) and "Delete connection"
    const connection = target.kind === 'leg' ? connections.find((c) => c.id === target.connectionId) : undefined
    const transport: MenuEntry[] = connection
      ? [
          {
            id: 'transport',
            label: t('conn.transport'),
            expanded: transportOpen,
            onSelect: () =>
              setOverlay((now) => (now?.kind === 'menu' ? { ...now, transportOpen: !transportOpen } : now)),
          },
          ...(transportOpen
            ? TRANSPORT_ORDER.map((mode) => ({
                id: `mode-${mode}`,
                label: t(`transport.${mode}`),
                icon: <TransportIcon mode={mode} />,
                checked: connection.transport === mode,
                indent: true,
                disabled: link.isPending,
                onSelect: () => changeMode(connection.id, mode),
              }))
            : []),
        ]
      : []
    // a pin: "Connect to…" (the other end is chosen in a list), unless it is already connected to every other pin
    const targets = target.kind === 'pin' ? validTargets(pins, connections, target.id) : null
    const connect: MenuEntry[] =
      target.kind === 'pin'
        ? [
            {
              id: 'connect',
              label: t('ctx.connect'),
              disabled: targets?.size === 0,
              hint: targets?.size === 0 ? t('ctx.connectNone') : undefined,
              onSelect: () => startConnecting(target.id),
            },
          ]
        : []
    return [
      ...transport,
      ...connect,
      {
        id: 'delete',
        label: target.kind === 'leg' ? t('ctx.deleteConnection') : t('ctx.deletePin'),
        disabled: !state.enabled,
        hint: state.blocked === 'connectingPin' ? t('ctx.deleteBlocked') : undefined,
        danger: true,
        onSelect: () => run(deleteAction(pins, connections, target)),
      },
    ]
  }

  const connectingPin = connecting ? (pins.find((p) => p.id === connecting) ?? null) : null
  const deleteConnection = deleting ? (connectionsOf(connections, deleting.id)[0] ?? null) : null

  return (
    <div className="relative isolate flex h-full min-h-0 w-full">
      <div className="relative min-w-0 flex-1">
        {/* the top bar and the actions come first in the tab order: the map and its controls are many stops */}
        {topBar && (
          <div className="absolute top-2 left-2 z-10 flex max-w-[calc(100%-4rem)] flex-wrap items-center gap-2">
            {back}
            <h1 className="bg-surface border-line flex min-h-11 min-w-0 items-center gap-2 rounded-xl border px-3 py-2 text-base font-semibold shadow">
              <span className="h-3 w-3 shrink-0 rounded-full" style={{ backgroundColor: hex }} aria-hidden="true" />
              <span className="truncate">{project.name}</span>
            </h1>
            {!readOnly && (
              <button
                type="button"
                className={`${fab} min-w-11`}
                aria-label={t('project.menu')}
                onClick={() => setMenu(true)}
              >
                …
              </button>
            )}
            {account}
          </div>
        )}
        {!readOnly && (
          // above the map credits (they stay readable on every width), not over them
          <button
            type="button"
            className={`${primaryClass} absolute right-3 bottom-12 z-10 shadow`}
            onClick={() => setAdding({ point: null })}
          >
            + {t('project.add')}
          </button>
        )}
        <MapView
          pins={mapPins}
          connections={mapConnections}
          color={project.color}
          selectedPinId={selection?.kind === 'pin' ? selection.id : null}
          selectedConnectionId={selection?.kind === 'leg' ? selection.connectionId : null}
          fitControl
          editable={!readOnly}
          targetsFor={(fromId) => validTargets(pins, connections, fromId)}
          revealPinId={reveal}
          onRevealed={() => setReveal(null)}
          onPinClick={(id, at) => {
            dismissChip()
            selectionAt.current = at
            // a second press on the selected pin opens its menu: the way to it on a touch screen without a long press
            if (!readOnly && selection?.kind === 'pin' && selection.id === id && Date.now() - closedAt.current > 400) {
              setOverlay({ kind: 'menu', target: { kind: 'pin', id }, at })
              return
            }
            setOverlay(null)
            setSelection({ kind: 'pin', id })
            hint('pin')
          }}
          onLegClick={(connectionId, at) => {
            dismissChip()
            selectionAt.current = at
            setSelection({ kind: 'leg', connectionId })
            setOverlay(readOnly ? null : { kind: 'edit', connectionId, at })
            hint('leg')
          }}
          onMapClick={
            readOnly
              ? undefined
              : (lat, lon, at) => {
                  // a press on empty ground first clears what is selected; only with nothing selected it offers a new pin
                  if (selection || overlay) {
                    dismissChip()
                    setSelection(null)
                    setOverlay(null)
                    return
                  }
                  dispatchChip({ type: 'tap', lat, lon, at })
                }
          }
          onMoveStart={dismissChip}
          onConnect={(fromId, toId, at) => {
            dismissChip()
            link.reset()
            setConnecting(null)
            setOverlay({ kind: 'create', fromId, toId, at })
          }}
          onPinMenu={(id, at) => {
            dismissChip()
            selectionAt.current = at
            setSelection({ kind: 'pin', id })
            setOverlay({ kind: 'menu', target: { kind: 'pin', id }, at })
          }}
          onLegMenu={(connectionId, at) => {
            dismissChip()
            selectionAt.current = at
            setSelection({ kind: 'leg', connectionId })
            setOverlay({ kind: 'menu', target: { kind: 'leg', connectionId }, at })
          }}
        />
        {pins.length === 0 && !readOnly && !adding && (
          <p
            role="status"
            className="bg-surface border-line pointer-events-none absolute inset-x-6 top-1/3 z-10 mx-auto max-w-sm rounded-xl border p-4 text-center shadow"
          >
            {t('project.emptyHint')}
          </p>
        )}
        {chip && !readOnly && (
          <AddHereChip
            chip={chip}
            onDismiss={dismissChip}
            onChoose={() => {
              setAdding({ point: { lat: chip.lat, lon: chip.lon } })
              dispatchChip({ type: 'choose' })
            }}
          />
        )}
        {overlay?.kind === 'create' && !readOnly && (
          <ModePopover
            at={overlay.at}
            ends={[nameOf(overlay.fromId), nameOf(overlay.toId)]}
            busy={link.isPending}
            onChoose={(mode) => connect(overlay.fromId, overlay.toId, mode)}
            onCancel={closeOverlay}
          />
        )}
        {overlay?.kind === 'edit' && editing && !readOnly && (
          <ConnectionCard
            at={overlay.at}
            ends={[nameOf(editing.pinAId), nameOf(editing.pinBId)]}
            current={editing.transport}
            onClose={closeOverlay}
          />
        )}
        {overlay?.kind === 'menu' && !readOnly && (
          <ContextMenu
            at={overlay.at}
            label={t('ctx.menu')}
            entries={menuEntries(overlay.target, overlay.transportOpen ?? false)}
            onClose={closeOverlay}
          />
        )}
        {notice && <NoticeBar notice={notice} onDismiss={dismiss} />}
      </div>

      {connectingPin && !readOnly && (
        <ConnectToDialog
          from={connectingPin}
          targets={pins.filter((p) => validTargets(pins, connections, connectingPin.id).has(p.id))}
          busy={link.isPending}
          error={link.error}
          onChoose={(toId, transport) =>
            link.mutate(
              { connectionId: newId(), input: { pinAId: connectingPin.id, pinBId: toId, transport } },
              { onSuccess: () => setConnecting(null) },
            )
          }
          onClose={() => {
            link.reset()
            setConnecting(null)
          }}
        />
      )}
      {adding && !readOnly && (
        <AddPinDialog
          point={adding.point}
          busy={upsert.isPending}
          error={upsert.error}
          onClose={() => {
            upsert.reset()
            setAdding(null)
          }}
          onPick={(place) => {
            const pinId = newId()
            upsert.mutate(
              { pinId, input: { place } },
              {
                onSuccess: () => {
                  setAdding(null)
                  setSelection({ kind: 'pin', id: pinId })
                  setReveal(pinId)
                },
              },
            )
          }}
        />
      )}
      {deleting && !readOnly && (
        <ConfirmDialog
          title={t('pin.deleteTitle', { name: deleting.place.name })}
          body={
            deleteConnection
              ? t('pin.deleteBodyConn', { name: nameOf(otherEnd(deleteConnection, deleting.id)) })
              : t('pin.deleteBody')
          }
          confirmLabel={t('common.delete')}
          cancelLabel={t('common.cancel')}
          busy={remove.isPending}
          error={remove.isError ? t(errorKey(remove.error)) : null}
          onConfirm={() => {
            const gone = deleting
            const goneConnection = deleteConnection
            remove.mutate(gone.id, {
              onSuccess: () => {
                setDeletingId(null)
                setSelection(null)
                show({
                  kind: 'info',
                  text: t('pin.deleted'),
                  action: { label: t('common.undo'), run: () => restore(gone, goneConnection) },
                })
              },
            })
          }}
          onCancel={() => {
            remove.reset()
            setDeletingId(null)
          }}
        />
      )}
      {menu && !readOnly && <ProjectMenu project={project} onClose={() => setMenu(false)} onDeleted={onDeleted} />}
    </div>
  )
}

const fab = 'border-line bg-surface min-h-11 rounded-xl border px-3 text-base shadow disabled:opacity-50'
