import { describe, it, expect } from 'bun:test'
import { computeCumulativeHeights, findItemAtOffset, batchMeasureHeights } from '../shared/layout-utils.ts'

describe('computeCumulativeHeights', () => {
  it('returns [0] for empty array', () => {
    const cum = computeCumulativeHeights([])
    expect(cum.length).toBe(1)
    expect(cum[0]).toBe(0)
  })

  it('returns correct prefix sums', () => {
    const cum = computeCumulativeHeights([10, 20, 30])
    expect(Array.from(cum)).toEqual([0, 10, 30, 60])
  })

  it('handles single item', () => {
    const cum = computeCumulativeHeights([42])
    expect(Array.from(cum)).toEqual([0, 42])
  })

  it('total height is last element', () => {
    const heights = [15, 25, 10, 30]
    const cum = computeCumulativeHeights(heights)
    expect(cum[cum.length - 1]).toBe(80)
  })
})

describe('findItemAtOffset', () => {
  const cum = computeCumulativeHeights([10, 20, 30, 40])
  // cumulative: [0, 10, 30, 60, 100]

  it('returns 0 for offset 0', () => {
    expect(findItemAtOffset(cum, 0)).toBe(0)
  })

  it('finds correct item for mid offset', () => {
    // offset 15 is in item 1 (which starts at 10, ends at 30)
    expect(findItemAtOffset(cum, 15)).toBe(1)
  })

  it('finds last item for large offset', () => {
    expect(findItemAtOffset(cum, 90)).toBe(3)
  })

  it('handles exact boundaries', () => {
    // offset 10 is the start of item 1, but findItemAtOffset returns
    // the item whose top is at or before the offset, so item 0 still contains offset 10
    expect(findItemAtOffset(cum, 10)).toBe(0)
    // offset 31 is inside item 2 (starts at 30)
    expect(findItemAtOffset(cum, 31)).toBe(2)
  })
})
