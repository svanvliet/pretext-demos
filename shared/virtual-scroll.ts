/**
 * Virtual scroll engine — renders only visible items from a large list.
 */
import { computeCumulativeHeights, findItemAtOffset } from './layout-utils.ts'

export type VirtualItem = {
  index: number
  offset: number
  height: number
}

export type VirtualScroller = {
  /** Recalculate visible items and update DOM. Call on scroll/resize. */
  update(): void
  /** Scroll to bring item into view. */
  scrollToItem(index: number, align?: 'start' | 'center' | 'end'): void
  /** Update total items (e.g. after prepending). */
  setHeights(heights: number[]): void
  /** Get total content height. */
  getTotalHeight(): number
  /** Get currently visible item range. */
  getVisibleRange(): { start: number; end: number }
  /** Clean up event listeners. */
  destroy(): void
}

export function createVirtualScroller(options: {
  container: HTMLElement
  heights: number[]
  overscan?: number
  renderItem: (item: VirtualItem) => HTMLElement
  recycleItem?: (element: HTMLElement, item: VirtualItem) => void
}): VirtualScroller {
  const { container, overscan = 200, renderItem, recycleItem } = options

  let heights = options.heights
  let cumulative = computeCumulativeHeights(heights)

  // Create inner spacer and viewport
  const spacer = document.createElement('div')
  spacer.style.position = 'relative'
  spacer.style.width = '100%'
  container.appendChild(spacer)

  // Track rendered elements
  const rendered = new Map<number, HTMLElement>()
  let lastStart = -1
  let lastEnd = -1

  function getTotalHeight(): number {
    return cumulative[cumulative.length - 1] ?? 0
  }

  function update(): void {
    const scrollTop = container.scrollTop
    const viewHeight = container.clientHeight
    const viewTop = scrollTop - overscan
    const viewBottom = scrollTop + viewHeight + overscan

    spacer.style.height = `${getTotalHeight()}px`

    // Find visible range
    const start = Math.max(0, findItemAtOffset(cumulative, Math.max(0, viewTop)))
    const end = Math.min(heights.length, findItemAtOffset(cumulative, viewBottom) + 1)

    // Remove items that went off-screen
    for (const [index, element] of rendered) {
      if (index < start || index >= end) {
        element.remove()
        rendered.delete(index)
      }
    }

    // Add/update visible items
    for (let i = start; i < end; i++) {
      const offset = cumulative[i]!
      const height = heights[i]!
      const item: VirtualItem = { index: i, offset, height }

      let element = rendered.get(i)
      if (element) {
        if (recycleItem) recycleItem(element, item)
      } else {
        element = renderItem(item)
        rendered.set(i, element)
        spacer.appendChild(element)
      }

      element.style.position = 'absolute'
      element.style.top = `${offset}px`
      element.style.left = '0'
      element.style.right = '0'
    }

    lastStart = start
    lastEnd = end
  }

  function scrollToItem(index: number, align: 'start' | 'center' | 'end' = 'start'): void {
    const offset = cumulative[index] ?? 0
    const height = heights[index] ?? 0
    const viewHeight = container.clientHeight

    let scrollTop: number
    if (align === 'center') {
      scrollTop = offset - (viewHeight - height) / 2
    } else if (align === 'end') {
      scrollTop = offset - viewHeight + height
    } else {
      scrollTop = offset
    }

    container.scrollTop = Math.max(0, scrollTop)
  }

  function setHeights(newHeights: number[]): void {
    heights = newHeights
    cumulative = computeCumulativeHeights(heights)
    // Clear all rendered nodes since positions changed
    for (const [, element] of rendered) element.remove()
    rendered.clear()
    update()
  }

  function getVisibleRange(): { start: number; end: number } {
    return { start: lastStart, end: lastEnd }
  }

  function onScroll(): void {
    update()
  }

  container.addEventListener('scroll', onScroll, { passive: true })

  function destroy(): void {
    container.removeEventListener('scroll', onScroll)
    for (const [, element] of rendered) element.remove()
    rendered.clear()
    spacer.remove()
  }

  return {
    update,
    scrollToItem,
    setHeights,
    getTotalHeight,
    getVisibleRange,
    destroy,
  }
}
