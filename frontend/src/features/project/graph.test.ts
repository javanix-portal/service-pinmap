import { describe, expect, it } from 'vitest'
import { connection, TRIP_CONNECTIONS as connections, TRIP_PINS as pins } from '../../test/trip'
import { canDeletePin, connectionsOf, degree, neighbours, otherEnd, validTargets } from './graph'

describe('degree and connectionsOf', () => {
  it('count the connections of a pin, whichever end it is', () => {
    expect(degree(connections, 'budapest')).toBe(2)
    expect(degree(connections, 'bilbao')).toBe(2)
    expect(degree(connections, 'gorliz')).toBe(1)
    expect(degree(connections, 'cadaques')).toBe(1)
    expect(degree(connections, 'paris')).toBe(0)
    expect(connectionsOf(connections, 'bilbao').map((c) => c.id)).toEqual(['c1', 'c2'])
  })

  it('are zero for an unknown pin', () => {
    expect(degree(connections, 'nowhere')).toBe(0)
  })
})

describe('otherEnd and neighbours', () => {
  it('see a connection from either of its pins', () => {
    const c = connections[0]!
    expect(otherEnd(c, 'budapest')).toBe('bilbao')
    expect(otherEnd(c, 'bilbao')).toBe('budapest')
  })

  it('collect the pins a pin is connected to', () => {
    expect([...neighbours(connections, 'budapest')].sort()).toEqual(['barcelona', 'bilbao'])
    expect(neighbours(connections, 'paris').size).toBe(0)
  })
})

describe('validTargets', () => {
  it('offers every other pin from a pin with no connections', () => {
    expect([...validTargets(pins, connections, 'paris')].sort()).toEqual(
      ['arenys', 'barcelona', 'bilbao', 'budapest', 'cadaques', 'gorliz'].sort(),
    )
  })

  it('offers pins that already have connections: connecting is not limited to a root or a last pin', () => {
    const targets = validTargets(pins, connections, 'gorliz')
    expect(targets.has('budapest')).toBe(true)
    expect(targets.has('arenys')).toBe(true)
    expect(targets.has('paris')).toBe(true)
  })

  it('leaves out the pin itself and the pins it is already connected to', () => {
    const targets = validTargets(pins, connections, 'budapest')
    expect(targets.has('budapest')).toBe(false)
    expect(targets.has('bilbao')).toBe(false)
    expect(targets.has('barcelona')).toBe(false)
    expect([...targets].sort()).toEqual(['arenys', 'cadaques', 'gorliz', 'paris'])
  })

  it('allows closing a loop: the end of the trip may be connected back to its start', () => {
    expect(validTargets(pins, connections, 'cadaques').has('budapest')).toBe(true)
    // once the loop is closed, those two are connected and no longer a target for each other
    const closed = [...connections, connection('c6', 'cadaques', 'budapest', 'TRAIN')]
    expect(validTargets(pins, closed, 'cadaques').has('budapest')).toBe(false)
    expect(validTargets(pins, closed, 'budapest').has('cadaques')).toBe(false)
  })

  it('is the same from both ends of a possible connection', () => {
    expect(validTargets(pins, connections, 'gorliz').has('arenys')).toBe(
      validTargets(pins, connections, 'arenys').has('gorliz'),
    )
  })

  it('is empty for an unknown pin and when there is nothing to connect to', () => {
    expect(validTargets(pins, connections, 'nowhere').size).toBe(0)
    expect(validTargets([pins[0]!], [], 'budapest').size).toBe(0)
  })
})

describe('canDeletePin', () => {
  it('is true for a pin with no connection or exactly one', () => {
    expect(canDeletePin(connections, 'paris')).toBe(true)
    expect(canDeletePin(connections, 'gorliz')).toBe(true)
    expect(canDeletePin(connections, 'cadaques')).toBe(true)
  })

  it('is false for a connecting pin, with two or more', () => {
    expect(canDeletePin(connections, 'budapest')).toBe(false)
    expect(canDeletePin(connections, 'arenys')).toBe(false)
  })

  it('becomes true once a connecting pin is freed down to one connection', () => {
    expect(
      canDeletePin(
        connections.filter((c) => c.id !== 'c3'),
        'budapest',
      ),
    ).toBe(true)
  })
})
