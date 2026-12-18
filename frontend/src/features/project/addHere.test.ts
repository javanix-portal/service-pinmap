import { describe, expect, it } from 'vitest'
import { CHIP_SIZE, chipPlacement, type ScreenPoint } from './addHere'

const at = (x: number, y: number, width = 360, height = 640): ScreenPoint => ({ x, y, width, height })

describe('chipPlacement', () => {
  it('centres the chip above the tapped point', () => {
    const { left, top } = chipPlacement(at(180, 300))
    expect(left).toBe(180 - CHIP_SIZE.width / 2)
    expect(top).toBeLessThan(300 - CHIP_SIZE.height)
  })
  it('keeps the chip inside on the left edge', () => expect(chipPlacement(at(5, 300)).left).toBe(8))
  it('keeps the chip inside on the right edge', () =>
    expect(chipPlacement(at(355, 300)).left).toBe(360 - CHIP_SIZE.width - 8))
  it('goes below the point when there is no room above', () => {
    const { top } = chipPlacement(at(180, 20))
    expect(top).toBeGreaterThan(20)
  })
  it('stays inside a container smaller than the chip', () => {
    const { left } = chipPlacement(at(50, 100, 120, 200))
    expect(left).toBe(8)
  })
})
