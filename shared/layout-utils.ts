/**
 * Layout computation helpers — higher-level utilities built on pretext primitives.
 */
import {
  prepare,
  layout,
  prepareWithSegments,
  walkLineRanges,
  type PreparedText,
  type PreparedTextWithSegments,
} from '@chenglou/pretext'

/**
 * Find the narrowest width that maintains the same line count as maxWidth.
 * This is the "balanced" width — text fills lines more evenly.
 */
export function findBalancedWidth(
  prepared: PreparedTextWithSegments,
  maxWidth: number,
  lineHeight: number
): { width: number; lineCount: number; raggedness: number } {
  const initial = layout(prepared, maxWidth, lineHeight)

  if (initial.lineCount <= 1) {
    // Single line — find the actual text width
    let textWidth = 0
    walkLineRanges(prepared, maxWidth, line => { textWidth = line.width })
    return { width: Math.ceil(textWidth), lineCount: 1, raggedness: 0 }
  }

  // Binary search for the narrowest width that keeps the same line count
  let lo = 1
  let hi = Math.ceil(maxWidth)

  while (lo < hi) {
    const mid = Math.floor((lo + hi) / 2)
    const midResult = layout(prepared, mid, lineHeight)
    if (midResult.lineCount <= initial.lineCount) {
      hi = mid
    } else {
      lo = mid + 1
    }
  }

  const raggedness = computeRaggednessForPrepared(prepared, lo)
  return { width: lo, lineCount: initial.lineCount, raggedness }
}

/**
 * Compute raggedness score: sum of squared differences between
 * each line width and the maximum line width. Lower = more balanced.
 */
export function computeRaggedness(
  text: string,
  font: string,
  width: number
): number {
  const prepared = prepareWithSegments(text, font)
  return computeRaggednessForPrepared(prepared, width)
}

export function computeRaggednessForPrepared(
  prepared: PreparedTextWithSegments,
  width: number
): number {
  const lineWidths: number[] = []
  walkLineRanges(prepared, width, line => lineWidths.push(line.width))

  if (lineWidths.length <= 1) return 0

  const maxW = Math.max(...lineWidths)
  let sum = 0
  for (const w of lineWidths) {
    const diff = maxW - w
    sum += diff * diff
  }
  return Math.round(sum)
}

/**
 * Batch height measurement — measure many items at once for virtualization.
 */
export function batchMeasureHeights(
  items: { prepared: PreparedText; maxWidth: number; lineHeight: number }[]
): number[] {
  const heights: number[] = new Array(items.length)
  for (let i = 0; i < items.length; i++) {
    const item = items[i]!
    heights[i] = layout(item.prepared, item.maxWidth, item.lineHeight).height
  }
  return heights
}

/**
 * Compute cumulative (prefix-sum) heights. Enables O(1) scroll-offset-to-item lookup.
 * cumulative[i] = sum of heights[0..i-1] (the top offset of item i).
 * cumulative[n] = total height.
 */
export function computeCumulativeHeights(heights: number[]): Float64Array {
  const n = heights.length
  const cumulative = new Float64Array(n + 1)
  for (let i = 0; i < n; i++) {
    cumulative[i + 1] = cumulative[i]! + heights[i]!
  }
  return cumulative
}

/**
 * Binary search: given a scroll offset, find the first item whose top is >= offset.
 */
export function findItemAtOffset(
  cumulativeHeights: Float64Array,
  offset: number
): number {
  let lo = 0
  let hi = cumulativeHeights.length - 1

  while (lo < hi) {
    const mid = (lo + hi) >>> 1
    if (cumulativeHeights[mid]! < offset) {
      lo = mid + 1
    } else {
      hi = mid
    }
  }
  return Math.max(0, lo - 1)
}

export { prepare, prepareWithSegments, layout, walkLineRanges }
export type { PreparedText, PreparedTextWithSegments }
