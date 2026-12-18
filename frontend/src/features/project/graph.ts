import type { Connection, Pin } from '../projects/queries'

/**
 * The pins of a project and the connections between them form a graph: a connection has no direction, a pin has any
 * number of connections, two pins have at most one between them, and loops are allowed. These helpers answer the
 * questions the screen asks about it; the server enforces the same rules.
 */

/** The connections that end at a pin. */
export function connectionsOf(connections: Connection[], pinId: string): Connection[] {
  return connections.filter((c) => c.pinAId === pinId || c.pinBId === pinId)
}

/** How many connections a pin has. */
export function degree(connections: Connection[], pinId: string): number {
  return connectionsOf(connections, pinId).length
}

/** The other end of a connection, seen from one of its pins. */
export function otherEnd(connection: Connection, pinId: string): string {
  return connection.pinAId === pinId ? connection.pinBId : connection.pinAId
}

/** The pins a pin is connected to. */
export function neighbours(connections: Connection[], pinId: string): Set<string> {
  return new Set(connectionsOf(connections, pinId).map((c) => otherEnd(c, pinId)))
}

/**
 * The pins a thread dragged from `fromId` may end on: any other pin of the project that is not already connected to
 * it. Nothing else limits it: a pin with connections is a valid target, and so is a pin that closes a loop.
 */
export function validTargets(pins: Pin[], connections: Connection[], fromId: string): Set<string> {
  const targets = new Set<string>()
  if (!pins.some((p) => p.id === fromId)) return targets
  const joined = neighbours(connections, fromId)
  for (const pin of pins) {
    if (pin.id !== fromId && !joined.has(pin.id)) targets.add(pin.id)
  }
  return targets
}

/**
 * A pin with no connection or with exactly one can be deleted (its connection goes with it). A pin with two or more
 * is a connecting pin: its connections have to be removed first.
 */
export function canDeletePin(connections: Connection[], pinId: string): boolean {
  return degree(connections, pinId) <= 1
}
