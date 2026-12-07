import { describe, expect, it } from 'vitest'
import { qrMatrix, qrSvgPath } from './qrMatrix'

const KEY = '0uNgMsq8-FQzIjIn4ablwe0tpcbrLHRkqXXQskoUb6Y' // 43 characters, like a real key

/** The 7×7 finder square in a QR corner: dark ring, light ring, dark 3×3 centre. */
function hasFinderAt(m: boolean[][], top: number, left: number): boolean {
  for (let r = 0; r < 7; r++) {
    for (let c = 0; c < 7; c++) {
      const ring = Math.max(Math.abs(r - 3), Math.abs(c - 3))
      const shouldBeDark = ring !== 2
      if (m[top + r][left + c] !== shouldBeDark) return false
    }
  }
  return true
}

describe('qrMatrix', () => {
  const m = qrMatrix(KEY)

  it('is square, sized for a 43-character key (version 4 at medium error correction: 33×33)', () => {
    expect(m).toHaveLength(33)
    expect(m.every((row) => row.length === 33)).toBe(true)
  })

  it('has the three corner finder squares a scanner looks for', () => {
    expect(hasFinderAt(m, 0, 0)).toBe(true)
    expect(hasFinderAt(m, 0, 26)).toBe(true)
    expect(hasFinderAt(m, 26, 0)).toBe(true)
  })

  it('is the same for the same key and different for another key', () => {
    expect(qrMatrix(KEY)).toEqual(m)
    expect(qrMatrix(KEY.replace('0', 'A'))).not.toEqual(m)
  })
})

describe('qrSvgPath', () => {
  it('draws one 1×1 square per dark module', () => {
    const m = [
      [true, false],
      [false, true],
    ]
    expect(qrSvgPath(m)).toBe('M0 0h1v1h-1z M1 1h1v1h-1z')
  })

  it('draws every dark module of a real code', () => {
    const m = qrMatrix(KEY)
    const dark = m.flat().filter(Boolean).length
    expect(qrSvgPath(m).match(/h1v1h-1z/g)).toHaveLength(dark)
  })
})
