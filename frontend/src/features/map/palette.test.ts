import { describe, expect, it } from 'vitest'
import { PROJECT_COLORS, shade } from './palette'

describe('palette', () => {
  it('has the eight colours of the contract, in the order the server assigns them', () => {
    expect(PROJECT_COLORS).toEqual(['red', 'orange', 'amber', 'green', 'teal', 'blue', 'violet', 'pink'])
  })

  it('gives every colour one hex shade, never the same one twice', () => {
    for (const color of PROJECT_COLORS) expect(shade(color)).toMatch(/^#[0-9a-f]{6}$/)
    expect(new Set(PROJECT_COLORS.map(shade)).size).toBe(PROJECT_COLORS.length)
  })

  describe('colours can be told apart', () => {
    const lin = (v: number) => {
      const c = v / 255
      return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
    }
    const channels = (hex: string) =>
      [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number]
    const toLab = ([r, g, b]: [number, number, number]) => {
      const [lr, lg, lb] = [lin(r), lin(g), lin(b)]
      const xyz = [
        (0.4124 * lr + 0.3576 * lg + 0.1805 * lb) / 0.95047,
        0.2126 * lr + 0.7152 * lg + 0.0722 * lb,
        (0.0193 * lr + 0.1192 * lg + 0.9505 * lb) / 1.08883,
      ]
      const f = (x: number) => (x > 0.008856 ? Math.cbrt(x) : 7.787 * x + 16 / 116)
      const [fx, fy, fz] = xyz.map(f) as [number, number, number]
      return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)] as const
    }
    const distance = (a: string, b: string) => {
      const [l1, a1, b1] = toLab(channels(a))
      const [l2, a2, b2] = toLab(channels(b))
      return Math.hypot(l1 - l2, a1 - a2, b1 - b2)
    }
    // red-green deficiency (deuteranopia), Machado et al. 2009
    const deuteranopia = (hex: string): string => {
      const m = [
        [0.367322, 0.860646, -0.227968],
        [0.280085, 0.672501, 0.047413],
        [-0.01182, 0.04294, 0.968881],
      ]
      const l = channels(hex).map(lin)
      const encode = (c: number) => 255 * (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055)
      const out = m.map((row) =>
        Math.round(encode(Math.max(0, Math.min(1, row[0]! * l[0]! + row[1]! * l[1]! + row[2]! * l[2]!)))),
      )
      return `#${out.map((v) => v.toString(16).padStart(2, '0')).join('')}`
    }
    const pairs = PROJECT_COLORS.flatMap((a, i) => PROJECT_COLORS.slice(i + 1).map((b) => [a, b] as const))

    it('differ from each other for normal colour vision', () => {
      for (const [a, b] of pairs) expect(distance(shade(a), shade(b)), `${a} and ${b}`).toBeGreaterThanOrEqual(38)
    })

    it('differ from each other with a red-green deficiency', () => {
      for (const [a, b] of pairs)
        expect(distance(deuteranopia(shade(a)), deuteranopia(shade(b))), `${a} and ${b}`).toBeGreaterThanOrEqual(14)
    })

    it('stand out from the land and the water of the basemap', () => {
      for (const color of PROJECT_COLORS)
        for (const ground of ['#bfe3b4', '#f5edd8', '#e2dfda', '#80deea'])
          expect(distance(shade(color), ground), `${color} on ${ground}`).toBeGreaterThanOrEqual(30)
    })
  })
})
