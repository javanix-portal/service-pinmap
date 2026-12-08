import {
  AttributionControl,
  Map,
  NavigationControl,
  Popup,
  addProtocol,
  setWorkerUrl,
  type GeoJSONSource,
  type IControl,
} from 'maplibre-gl'
// MapLibre 6 starts its module worker from a file next to its own module. The production bundle has no such file,
// so Vite emits the worker as an asset and MapLibre is told where it is.
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url'
import { Protocol } from 'pmtiles'
import { useEffect, useRef } from 'react'
import { useLocale, useT } from '../../i18n'
import { DEFAULT_RADIUS_KM, findCitiesNearby, type NearbyCity } from './geoQueries'
import { createLongPress } from './longPress'
import { FLAG_IMAGE, FLAG_POLE_X, registerImages } from './mapImages'
import {
  boundsOf,
  iconCollection,
  pinCollection,
  threadCollection,
  type DragState,
  type MapConnection,
  type MapPin,
} from './mapData'
import { buildStyle } from './mapStyle'
import { shade, type ProjectColor } from './palette'
import { buildPopup } from './popupContent'

// Lets MapLibre read tiles from a single .pmtiles file with HTTP range requests.
addProtocol('pmtiles', new Protocol().tile)
setWorkerUrl(workerUrl)

const THREAD_CASING = 'thread-casing'
const THREAD = 'thread'
const THREAD_HIT = 'thread-hit'
const RUBBER = 'rubber'
const VALID_RING = 'pins-valid'
const ICONS = 'leg-icons'
const FLAGS = 'flags'
/** The flags that are not inside a circle, from the clustered source. */
const FLAGS_LOOSE = 'flags-loose'
const CLUSTERS = 'clusters'
const CLUSTER_COUNT = 'cluster-count'
const CLUSTER_SOURCE = 'pin-clusters'
/** Flags closer than this on the screen (in pixels) share a circle; from the zoom after this one every flag is its own. */
const CLUSTER_RADIUS = 48
const CLUSTER_MAX_ZOOM = 10
const MAX_ZOOM = 11
/** The selected flag again, on top of all others, with its name drawn whatever collides with it. */
const PINS_SELECTED = 'pins-selected'
const EMPTY = { type: 'FeatureCollection', features: [] } as const
/** A click this soon after a long press or a drag is the end of that gesture, not a tap. */
const CLICK_AFTER_LONG_PRESS_MS = 700
/** A mouse press on a flag becomes a thread after this many pixels of movement. */
const LINK_DRAG_PX = 6
/** A finger held this long on a flag arms the thread (the flags that can take it light up); the menu comes later. */
const LINK_ARM_MS = 400
/** The long press of a flag or a thread, for its menu: after the time to arm a thread. */
const MENU_PRESS_MS = 700

export interface Point {
  x: number
  y: number
}

interface Props {
  pins?: MapPin[]
  connections?: MapConnection[]
  /** The colour of the project: its flags and threads. */
  color?: ProjectColor
  selectedPinId?: string | null
  /** The id of the connection that is selected. */
  selectedConnectionId?: string | null
  /** A "Fit to project" button next to the zoom buttons. */
  fitControl?: boolean
  /** The owner edits: a flag can be dragged to another to connect them, and menus open. A viewer only looks. */
  editable?: boolean
  /** The pins a thread dragged from this pin may end on. */
  targetsFor?: (fromId: string) => ReadonlySet<string>
  /** A pin that was just added and has to come into view (the camera eases to it when it is outside the map). */
  revealPinId?: string | null
  onRevealed?: () => void
  /** A press on a pin, where it was on the map. */
  onPinClick?: (id: string, at: Point) => void
  onLegClick?: (connectionId: string, at: Point) => void
  /** A tap on an empty place: where it is on the map and on the screen (relative to the map container). */
  onMapClick?: (lat: number, lon: number, at: { x: number; y: number; width: number; height: number }) => void
  /** The map starts moving (pan, zoom, fit): a pending tap no longer points at the same place. */
  onMoveStart?: () => void
  /** A thread was dragged from a pin and released on another one that accepts it. */
  onConnect?: (fromId: string, toId: string, at: Point) => void
  /** Right click or long press on a pin or on a connection. */
  onPinMenu?: (id: string, at: Point) => void
  onLegMenu?: (connectionId: string, at: Point) => void
  /** The anonymous map: a tap on an empty place lists the cities near it. */
  nearbyPopup?: boolean
  className?: string
}

/** The names MapLibre gives its controls, in the language of the app. */
const controlLabels = (t: (key: 'map.zoomIn' | 'map.zoomOut' | 'map.attributionToggle') => string) => ({
  'NavigationControl.ZoomIn': t('map.zoomIn'),
  'NavigationControl.ZoomOut': t('map.zoomOut'),
  'AttributionControl.ToggleAttribution': t('map.attributionToggle'),
})

const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false

/** The "Fit to project" button, in the control column under the zoom buttons and drawn like them. */
class FitControl implements IControl {
  private readonly container = document.createElement('div')
  private readonly button = document.createElement('button')

  constructor(onFit: () => void) {
    this.container.className = 'maplibregl-ctrl maplibregl-ctrl-group'
    this.button.type = 'button'
    this.button.dataset.testid = 'fit-control'
    this.button.innerHTML =
      '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#333" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="margin:auto;display:block"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>'
    this.button.addEventListener('click', onFit)
    this.container.append(this.button)
  }

  update(label: string) {
    this.button.setAttribute('aria-label', label)
    this.button.title = label
  }

  onAdd() {
    return this.container
  }

  onRemove() {
    this.container.remove()
  }
}

export function MapView({
  pins = [],
  connections = [],
  color = 'blue',
  selectedPinId,
  selectedConnectionId,
  fitControl = false,
  editable = false,
  targetsFor,
  revealPinId = null,
  onRevealed,
  onPinClick,
  onLegClick,
  onMapClick,
  onMoveStart,
  onConnect,
  onPinMenu,
  onLegMenu,
  nearbyPopup = false,
  className,
}: Props) {
  const t = useT()
  const locale = useLocale()
  const container = useRef<HTMLDivElement>(null)
  const mapRef = useRef<Map | null>(null)
  const ready = useRef(false)
  const fitButton = useRef<FitControl | null>(null)
  const drag = useRef<{ fromId: string; pointerId: number; state: DragState } | null>(null)
  // the handlers and data change on every render; the map is created once and reads the latest through this ref
  const latest = useRef({
    pins,
    connections,
    color,
    selectedPinId,
    selectedConnectionId,
    editable,
    fitControl,
    targetsFor,
    onRevealed,
    onPinClick,
    onLegClick,
    onMapClick,
    onMoveStart,
    onConnect,
    onPinMenu,
    onLegMenu,
    nearbyPopup,
    locale,
    t,
  })
  latest.current = {
    pins,
    connections,
    color,
    selectedPinId,
    selectedConnectionId,
    editable,
    fitControl,
    targetsFor,
    onRevealed,
    onPinClick,
    onLegClick,
    onMapClick,
    onMoveStart,
    onConnect,
    onPinMenu,
    onLegMenu,
    nearbyPopup,
    locale,
    t,
  }

  useEffect(() => {
    const element = container.current!
    const labels = latest.current.t
    const map = new Map({
      container: element,
      style: buildStyle(window.location.origin, latest.current.locale),
      // the attribution is a control of our own below (always written out, never collapsed behind an icon)
      attributionControl: false,
      // resizing is ours (below): the built-in observer repaints on the next frame, so the canvas is blank for a frame
      trackResize: false,
      locale: controlLabels(labels),
      center: [10, 30],
      zoom: 2,
      minZoom: 1,
      maxZoom: MAX_ZOOM, // the archive ends at zoom 8; MapLibre scales the last level beyond it
    })
    mapRef.current = map
    // The side navigation opening or closing changes only the container, and its width animates (about 150 ms), so this
    // runs on every frame of it. The observer fires after layout and before paint: resizing and redrawing synchronously
    // puts the new size and the new picture into the same frame; a resize alone clears the canvas until the next frame,
    // which showed as flicker.
    const resizer = new ResizeObserver(() => {
      map.resize()
      map.redraw()
    })
    resizer.observe(element)
    // the browser harness (frontend/e2e) reads the map; the flag is never set for the image
    if (import.meta.env.VITE_E2E) (window as unknown as { __pinmapMap?: Map }).__pinmapMap = map
    map.addControl(new NavigationControl({ showCompass: false }), 'top-right')
    if (latest.current.fitControl) {
      fitButton.current = new FitControl(() => fit(map))
      fitButton.current.update(latest.current.t('map.fit'))
      map.addControl(fitButton.current, 'top-right')
    }
    // the credits stay readable text on every screen size (ODbL); the screen keeps clear of them (see ProjectView)
    map.addControl(new AttributionControl({ compact: false }), 'bottom-left')

    map.on('load', () => {
      const hex = shade(latest.current.color)
      registerImages(map, hex)
      for (const id of ['threads', 'icons', 'pins', 'rubber'])
        map.addSource(id, { type: 'geojson', data: EMPTY as never })
      // the flags that may share a circle; the selected flag and every flag during a drag are in 'pins' instead
      map.addSource(CLUSTER_SOURCE, {
        type: 'geojson',
        data: EMPTY as never,
        cluster: true,
        clusterRadius: CLUSTER_RADIUS,
        clusterMaxZoom: CLUSTER_MAX_ZOOM,
      })
      const round = { 'line-cap': 'round', 'line-join': 'round' } as const
      // the thread of the project: one colour, solid, with a thin white edge so it reads over any map colour
      map.addLayer({
        id: THREAD_CASING,
        type: 'line',
        source: 'threads',
        layout: round,
        paint: { 'line-color': '#ffffff', 'line-opacity': 0.85, 'line-width': ['case', ['get', 'selected'], 8, 6] },
      })
      map.addLayer({
        id: THREAD,
        type: 'line',
        source: 'threads',
        layout: round,
        paint: { 'line-color': hex, 'line-width': ['case', ['get', 'selected'], 5, 3.5] },
      })
      map.addLayer({ id: THREAD_HIT, type: 'line', source: 'threads', paint: { 'line-width': 18, 'line-opacity': 0 } })
      map.addLayer({
        id: RUBBER,
        type: 'line',
        source: 'rubber',
        layout: round,
        paint: { 'line-color': hex, 'line-width': 3.5, 'line-opacity': 0.65, 'line-dasharray': [1.5, 1.5] },
      })
      map.addLayer({
        id: VALID_RING,
        type: 'circle',
        source: 'pins',
        filter: ['==', ['get', 'valid'], true],
        paint: {
          'circle-radius': 15,
          'circle-color': '#ffffff',
          'circle-opacity': 0.5,
          'circle-stroke-color': hex,
          'circle-stroke-width': ['case', ['get', 'hot'], 4, 2],
        },
      })
      map.addLayer({
        id: ICONS,
        type: 'symbol',
        source: 'icons',
        layout: {
          'icon-image': ['concat', 'mode-', ['get', 'transport']],
          'icon-size': 0.9,
          'icon-allow-overlap': true,
          'icon-ignore-placement': true,
        },
      })
      const flagLayout = {
        'icon-image': FLAG_IMAGE,
        'icon-anchor': 'bottom-left',
        'icon-offset': [-FLAG_POLE_X, 0],
        'icon-size': ['case', ['get', 'selected'], 1.3, 1],
        'icon-allow-overlap': true,
        'icon-ignore-placement': true,
        // the name hides where it would overlap another label; the flag never does
        'text-field': ['get', 'name'],
        'text-font': ['Noto Sans Medium'],
        'text-size': 12,
        'text-anchor': 'top',
        'text-offset': [0, 0.4],
        'text-optional': true,
        'text-max-width': 9,
      } as const
      map.addLayer({
        id: FLAGS,
        type: 'symbol',
        source: 'pins',
        layout: flagLayout as never,
        paint: {
          'icon-opacity': ['case', ['get', 'dim'], 0.35, 1],
          // the name of the selected pin is drawn by its own layer below
          'text-opacity': ['case', ['get', 'selected'], 0, ['case', ['get', 'dim'], 0.35, 1]],
          'text-color': '#1d2733',
          'text-halo-color': '#ffffff',
          'text-halo-width': 1.6,
        },
      })
      map.addLayer({
        id: FLAGS_LOOSE,
        type: 'symbol',
        source: CLUSTER_SOURCE,
        filter: ['!', ['has', 'point_count']],
        layout: flagLayout as never,
        paint: { 'text-color': '#1d2733', 'text-halo-color': '#ffffff', 'text-halo-width': 1.6 },
      })
      map.addLayer({
        id: CLUSTERS,
        type: 'circle',
        source: CLUSTER_SOURCE,
        filter: ['has', 'point_count'],
        paint: {
          'circle-color': hex,
          'circle-radius': ['step', ['get', 'point_count'], 15, 10, 19, 50, 23],
          'circle-stroke-color': '#ffffff',
          'circle-stroke-width': 2.5,
        },
      })
      map.addLayer({
        id: CLUSTER_COUNT,
        type: 'symbol',
        source: CLUSTER_SOURCE,
        filter: ['has', 'point_count'],
        layout: {
          'text-field': ['get', 'point_count_abbreviated'],
          'text-font': ['Noto Sans Medium'],
          'text-size': 13,
          'text-allow-overlap': true,
          'text-ignore-placement': true,
        },
        paint: { 'text-color': '#ffffff' },
      })
      map.addLayer({
        id: PINS_SELECTED,
        type: 'symbol',
        source: 'pins',
        filter: ['==', ['get', 'selected'], true],
        layout: {
          'icon-image': FLAG_IMAGE,
          'icon-anchor': 'bottom-left',
          'icon-offset': [-FLAG_POLE_X, 0],
          'icon-size': 1.3,
          'icon-allow-overlap': true,
          'icon-ignore-placement': true,
          'text-field': ['get', 'name'],
          'text-font': ['Noto Sans Medium'],
          'text-size': 14,
          'text-anchor': 'top',
          'text-offset': [0, 0.5],
          'text-max-width': 12,
          // never hidden by other labels: the selected pin always says what it is
          'text-optional': false,
          'text-allow-overlap': true,
          'text-ignore-placement': true,
        },
        paint: { 'text-color': '#1d2733', 'text-halo-color': '#ffffff', 'text-halo-width': 2 },
      })
      ready.current = true
      push(map)
      fit(map)
    })

    const at = (x: number, y: number): Point => ({ x, y })
    const relative = (clientX: number, clientY: number): Point => {
      const box = element.getBoundingClientRect()
      return at(clientX - box.left, clientY - box.top)
    }
    const around = (p: Point, radius = 6): [[number, number], [number, number]] => [
      [p.x - radius, p.y - radius],
      [p.x + radius, p.y + radius],
    ]
    /** The pin or the connection at a point of the map, a pin first. */
    const hitAt = (
      p: Point,
    ):
      | { kind: 'pin'; id: string }
      | { kind: 'cluster'; clusterId: number; at: [number, number] }
      | { kind: 'leg'; connectionId: string }
      | null => {
      if (!ready.current) return null
      const cluster = map.queryRenderedFeatures(around(p, 2), { layers: [CLUSTERS] })[0]
      if (cluster)
        return {
          kind: 'cluster',
          clusterId: Number(cluster.properties.cluster_id),
          at: (cluster.geometry as unknown as { coordinates: [number, number] }).coordinates,
        }
      const pin = map.queryRenderedFeatures(around(p), { layers: [FLAGS, FLAGS_LOOSE] })[0]
      if (pin) return { kind: 'pin', id: String(pin.properties.id) }
      const leg = map.queryRenderedFeatures(around(p, 2), { layers: [THREAD_HIT, ICONS] })[0]
      if (leg) return { kind: 'leg', connectionId: String(leg.properties.connectionId) }
      return null
    }
    const openMenu = (p: Point): boolean => {
      const now = latest.current
      if (!now.editable) return false
      const hit = hitAt(p)
      if (!hit || hit.kind === 'cluster') return false
      if (hit.kind === 'pin') now.onPinMenu?.(hit.id, p)
      else now.onLegMenu?.(hit.connectionId, p)
      return true
    }

    let pending: AbortController | undefined
    let quietUntil = 0
    map.on('click', async (event) => {
      if (Date.now() < quietUntil) return
      const now = latest.current
      const hit = hitAt(event.point)
      if (hit?.kind === 'cluster') {
        // a circle splits when the map is close enough: zoom to that
        void (map.getSource(CLUSTER_SOURCE) as GeoJSONSource)
          .getClusterExpansionZoom(hit.clusterId)
          .then((zoom) =>
            map.easeTo({ center: hit.at, zoom: Math.min(zoom, MAX_ZOOM), duration: reducedMotion() ? 0 : 500 }),
          )
          .catch(() => undefined)
        return
      }
      if (hit?.kind === 'pin') return now.onPinClick?.(hit.id, at(event.point.x, event.point.y))
      if (hit?.kind === 'leg') return now.onLegClick?.(hit.connectionId, at(event.point.x, event.point.y))
      const { lat, lng } = event.lngLat
      const box = map.getContainer()
      now.onMapClick?.(lat, lng, {
        x: event.point.x,
        y: event.point.y,
        width: box.clientWidth,
        height: box.clientHeight,
      })
      if (!now.nearbyPopup) return
      pending?.abort()
      pending = new AbortController()
      let nearby: NearbyCity[] | Error
      try {
        nearby = await findCitiesNearby(lat, lng, DEFAULT_RADIUS_KM, pending.signal)
      } catch (error) {
        if (pending.signal.aborted) return
        nearby = error instanceof Error ? error : new Error(String(error))
      }
      const r = String(DEFAULT_RADIUS_KM)
      new Popup({ maxWidth: '320px' })
        .setLngLat(event.lngLat)
        .setDOMContent(
          buildPopup(
            nearby,
            {
              title: now.t('map.nearbyTitle', { radius: r }),
              empty: now.t('map.nearbyNone', { radius: r }),
              failed: (reason) => now.t('map.nearbyFailed', { reason }),
            },
            now.locale,
          ),
        )
        .addTo(map)
    })
    map.on('movestart', () => latest.current.onMoveStart?.())
    for (const layer of [FLAGS, FLAGS_LOOSE, CLUSTERS, THREAD_HIT, ICONS]) {
      map.on('mouseenter', layer, () => (map.getCanvas().style.cursor = 'pointer'))
      map.on('mouseleave', layer, () => (map.getCanvas().style.cursor = ''))
    }

    // right click: the menu of what is under the pointer; elsewhere the browser keeps its own menu
    let lastLongPress = 0
    const onContextMenu = (event: MouseEvent) => {
      if (Date.now() - lastLongPress < 1000) return event.preventDefault()
      if (openMenu(relative(event.clientX, event.clientY))) event.preventDefault()
    }
    // a long press on a touch screen does the same
    const press = createLongPress({
      delay: MENU_PRESS_MS,
      onLongPress: (x, y) => {
        // a thread that was armed by the hold gives way to the menu
        endLink(null)
        if (!openMenu(at(x, y))) return
        lastLongPress = Date.now()
        quietUntil = lastLongPress + CLICK_AFTER_LONG_PRESS_MS
      },
    })

    // A thread is pulled from a flag, as a task is in the skills map: a mouse drags at once (a press without movement is
    // a click), a finger arms it by holding (a swipe still pans); dropped on a flag that can take it, it opens the choice
    // of the transport; Escape, a drop elsewhere or a lost pointer ends it with nothing made.
    interface Link {
      fromId: string
      pointerId: number
      sx: number
      sy: number
      touch: boolean
      live: boolean
      armTimer?: ReturnType<typeof setTimeout>
    }
    let link: Link | null = null
    const goLive = (l: Link) => {
      const targets = latest.current.targetsFor?.(l.fromId) ?? new Set<string>()
      drag.current = { fromId: l.fromId, pointerId: l.pointerId, state: { targets, hotId: null } }
      l.live = true
      element.setPointerCapture(l.pointerId)
      push(map)
    }
    const endLink = (drop: Point | null) => {
      const l = link
      if (!l) return
      clearTimeout(l.armTimer)
      link = null
      map.dragPan.enable()
      if (!l.live) return
      const current = drag.current
      drag.current = null
      if (element.hasPointerCapture(l.pointerId)) element.releasePointerCapture(l.pointerId)
      // the rubber line is cleared by `push`, which sees no drag any more
      push(map)
      quietUntil = Date.now() + CLICK_AFTER_LONG_PRESS_MS
      if (drop && current?.state.hotId) latest.current.onConnect?.(current.fromId, current.state.hotId, drop)
    }
    const moveLink = (l: Link, p: Point) => {
      const from = latest.current.pins.find((pin) => pin.id === l.fromId)
      const current = drag.current
      if (!from || !current) return
      const lngLat = map.unproject([p.x, p.y])
      ;(map.getSource('rubber') as GeoJSONSource | undefined)?.setData({
        type: 'Feature',
        properties: {},
        geometry: {
          type: 'LineString',
          coordinates: [
            [from.lon, from.lat],
            [lngLat.lng, lngLat.lat],
          ],
        },
      } as never)
      const hit = map
        .queryRenderedFeatures(
          [
            [p.x - 14, p.y - 14],
            [p.x + 14, p.y + 14],
          ],
          { layers: [FLAGS] },
        )
        .map((f) => String(f.properties.id))
        .find((id) => current.state.targets.has(id) && id !== l.fromId)
      const hotId = hit ?? null
      if (hotId !== current.state.hotId) {
        current.state = { ...current.state, hotId }
        push(map)
      }
    }

    const onPointerDown = (event: PointerEvent) => {
      if (!event.isPrimary) {
        press.cancel()
        endLink(null)
        return
      }
      const touch = event.pointerType === 'touch'
      const p = relative(event.clientX, event.clientY)
      if (touch) press.start(p.x, p.y)
      else press.cancel()
      if (!latest.current.editable || link) return
      // only the primary button pulls a thread: a right click (or ctrl-click) on a flag is its menu
      if (!touch && (event.button !== 0 || event.ctrlKey)) return
      const hit = hitAt(p)
      if (hit?.kind !== 'pin') return
      const l: Link = {
        fromId: hit.id,
        pointerId: event.pointerId,
        sx: event.clientX,
        sy: event.clientY,
        touch,
        live: false,
      }
      link = l
      // the pointer is the thread's, not the map's, from here to its release
      if (!touch) map.dragPan.disable()
      else
        l.armTimer = setTimeout(() => {
          if (link !== l || l.live) return
          map.dragPan.disable()
          navigator.vibrate?.(15)
          goLive(l)
        }, LINK_ARM_MS)
    }
    const onPointerMove = (event: PointerEvent) => {
      const p = relative(event.clientX, event.clientY)
      if (event.pointerType === 'touch') press.move(p.x, p.y)
      const l = link
      if (!l || l.pointerId !== event.pointerId) return
      if (!l.live) {
        const moved = Math.hypot(event.clientX - l.sx, event.clientY - l.sy)
        if (!l.touch && moved >= LINK_DRAG_PX) goLive(l)
        // a finger that moves before the hold is over is panning the map
        else if (l.touch && moved > LINK_DRAG_PX) endLink(null)
        if (!l.live) return
      }
      moveLink(l, p)
    }
    const onPointerUp = (event: PointerEvent) => {
      press.end()
      if (link && link.pointerId === event.pointerId) endLink(relative(event.clientX, event.clientY))
    }
    const onPointerCancel = () => {
      press.cancel()
      endLink(null)
    }
    // the pointer can be lost without a pointerup reaching the map (released outside the window, the window losing focus)
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') endLink(null)
    }
    const onLost = (event: PointerEvent) => {
      if (link?.live && event.pointerId === link.pointerId) endLink(null)
    }
    const onBlur = () => endLink(null)
    element.addEventListener('contextmenu', onContextMenu)
    element.addEventListener('pointerdown', onPointerDown)
    element.addEventListener('pointermove', onPointerMove)
    element.addEventListener('pointerup', onPointerUp)
    element.addEventListener('pointercancel', onPointerCancel)
    element.addEventListener('lostpointercapture', onLost)
    window.addEventListener('keydown', onKey)
    window.addEventListener('blur', onBlur)
    window.addEventListener('pointerup', onBlur)

    return () => {
      press.cancel()
      endLink(null)
      element.removeEventListener('contextmenu', onContextMenu)
      element.removeEventListener('pointerdown', onPointerDown)
      element.removeEventListener('pointermove', onPointerMove)
      element.removeEventListener('pointerup', onPointerUp)
      element.removeEventListener('pointercancel', onPointerCancel)
      element.removeEventListener('lostpointercapture', onLost)
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('blur', onBlur)
      window.removeEventListener('pointerup', onBlur)
      resizer.disconnect()
      pending?.abort()
      fitButton.current = null
      ready.current = false
      mapRef.current = null
      map.remove()
    }
  }, [])

  function push(map: Map) {
    const now = latest.current
    const source = (id: string) => map.getSource(id) as GeoJSONSource | undefined
    // the selected flag is never inside a circle, and while a thread is dragged no flag is: those are in 'pins' (with the
    // marks of the drag), the others in the clustered source
    const dragging = drag.current?.state
    const alone = (pin: MapPin) => dragging != null || pin.id === now.selectedPinId
    source('pins')?.setData(pinCollection(now.pins.filter(alone), now.selectedPinId, dragging) as never)
    source(CLUSTER_SOURCE)?.setData(
      pinCollection(
        now.pins.filter((pin) => !alone(pin)),
        null,
      ) as never,
    )
    if (!dragging) source('rubber')?.setData(EMPTY as never)
    source('threads')?.setData(threadCollection(now.pins, now.connections, now.selectedConnectionId) as never)
    source('icons')?.setData(iconCollection(now.pins, now.connections) as never)
  }

  function fit(map: Map) {
    const box = boundsOf(latest.current.pins)
    if (!box) return
    const duration = reducedMotion() ? 0 : 600
    if (box[0][0] === box[1][0] && box[0][1] === box[1][1]) map.easeTo({ center: box[0], zoom: 6, duration })
    else map.fitBounds(box, { padding: 60, maxZoom: 8, duration })
  }

  useEffect(() => {
    if (mapRef.current && ready.current) push(mapRef.current)
  }, [pins, connections, selectedPinId, selectedConnectionId, editable])

  // a pin that has just been added comes into view: the camera eases to it when it is outside the map
  useEffect(() => {
    const map = mapRef.current
    if (!map || !ready.current || !revealPinId) return
    const pin = pins.find((p) => p.id === revealPinId)
    if (!pin) return
    const p = map.project([pin.lon, pin.lat])
    const box = map.getContainer()
    const visible = p.x >= 24 && p.x <= box.clientWidth - 24 && p.y >= 64 && p.y <= box.clientHeight - 24
    if (!visible)
      map.easeTo({ center: [pin.lon, pin.lat], zoom: Math.max(map.getZoom(), 5), duration: reducedMotion() ? 0 : 600 })
    latest.current.onRevealed?.()
  }, [pins, revealPinId])

  // the names of the zoom buttons follow the language of the app when it changes while the map is open
  useEffect(() => {
    const element = container.current
    if (!element) return
    const names: [string, string][] = [
      ['.maplibregl-ctrl-zoom-in', t('map.zoomIn')],
      ['.maplibregl-ctrl-zoom-out', t('map.zoomOut')],
    ]
    for (const [selector, text] of names) {
      const button = element.querySelector(selector)
      button?.setAttribute('aria-label', text)
      button?.setAttribute('title', text)
    }
  }, [t])

  useEffect(() => {
    const map = mapRef.current
    if (!map || !ready.current) return
    const hex = shade(color)
    registerImages(map, hex)
    map.setPaintProperty(THREAD, 'line-color', hex)
    map.setPaintProperty(CLUSTERS, 'circle-color', hex)
    map.setPaintProperty(RUBBER, 'line-color', hex)
    map.setPaintProperty(VALID_RING, 'circle-stroke-color', hex)
  }, [color])

  // the name of the fit button follows the language
  useEffect(() => {
    fitButton.current?.update(t('map.fit'))
  }, [t])

  return (
    <div className={`relative ${className ?? 'h-full w-full'}`}>
      {/* maplibre-gl.css is not in a CSS layer and sets position:relative on .maplibregl-map, which beats the layered Tailwind
          utilities (absolute, inset-0) and left the container 0 px high: size it with width and height instead. */}
      <div ref={container} className="h-full w-full" role="application" aria-label={t('map.title')} />
    </div>
  )
}
