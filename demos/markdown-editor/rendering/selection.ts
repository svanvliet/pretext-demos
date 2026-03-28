/**
 * Selection Manager — renders selection highlights as overlay divs.
 */
import type { SelectionRange, CursorPosition, BlockNode } from '../core/types.ts'
import { normalizeRange, blockToText } from '../core/types.ts'
import { BlockRenderer, getLineHeightForBlock } from './renderer.ts'

export class SelectionManager {
  private container: HTMLElement
  private highlights: HTMLDivElement[] = []

  constructor(container: HTMLElement) {
    this.container = container
  }

  updateHighlights(
    range: SelectionRange | null,
    doc: BlockNode[],
    renderer: BlockRenderer
  ): void {
    this.clear()
    if (!range) return

    const { start, end } = normalizeRange(range)
    if (start.blockIndex === end.blockIndex && start.offset === end.offset) return

    const containerRect = this.container.getBoundingClientRect()

    for (let blockIdx = start.blockIndex; blockIdx <= end.blockIndex; blockIdx++) {
      const block = doc[blockIdx]
      if (!block) continue

      const rendered = renderer.getRenderedBlock(block.id)
      if (!rendered) continue

      const blockEl = rendered.element
      const blockRect = blockEl.getBoundingClientRect()
      const lines = rendered.lines
      const lineHeight = getLineHeightForBlock(block)

      const blockStartOffset = blockIdx === start.blockIndex ? start.offset : 0
      const blockEndOffset = blockIdx === end.blockIndex ? end.offset : blockToText(block).length

      for (let i = 0; i < lines.length; i++) {
        const line = lines[i]!
        const lineStart = line.charOffset
        const lineEnd = lineStart + line.text.length

        // Check if this line overlaps the selection
        if (lineEnd <= blockStartOffset || lineStart >= blockEndOffset) continue

        const selStart = Math.max(lineStart, blockStartOffset) - lineStart
        const selEnd = Math.min(lineEnd, blockEndOffset) - lineStart

        const lineEl = blockEl.children[i] as HTMLElement | undefined
        if (!lineEl) continue

        const lineRect = lineEl.getBoundingClientRect()
        const startPx = this.measureOffset(lineEl, selStart)
        const endPx = selEnd >= line.text.length
          ? lineRect.width
          : this.measureOffset(lineEl, selEnd)

        const highlight = document.createElement('div')
        highlight.className = 'ed-selection-highlight'
        highlight.style.left = `${lineRect.left - containerRect.left + startPx}px`
        highlight.style.top = `${lineRect.top - containerRect.top}px`
        highlight.style.width = `${Math.max(2, endPx - startPx)}px`
        highlight.style.height = `${lineHeight}px`
        this.container.appendChild(highlight)
        this.highlights.push(highlight)
      }
    }
  }

  private measureOffset(el: HTMLElement, charOffset: number): number {
    if (charOffset <= 0) return 0

    const range = document.createRange()
    let remaining = charOffset
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
    let node: Text | null
    while ((node = walker.nextNode() as Text | null) !== null) {
      const len = node.textContent?.length ?? 0
      if (remaining <= len) {
        range.setStart(node, remaining)
        range.setEnd(node, remaining)
        const rect = range.getBoundingClientRect()
        const elRect = el.getBoundingClientRect()
        return rect.left - elRect.left
      }
      remaining -= len
    }
    return el.getBoundingClientRect().width
  }

  clear(): void {
    for (const h of this.highlights) h.remove()
    this.highlights.length = 0
  }

  getSelectedText(doc: BlockNode[], range: SelectionRange): string {
    const { start, end } = normalizeRange(range)
    if (start.blockIndex === end.blockIndex) {
      const text = blockToText(doc[start.blockIndex]!)
      return text.slice(start.offset, end.offset)
    }

    const parts: string[] = []
    for (let i = start.blockIndex; i <= end.blockIndex; i++) {
      const text = blockToText(doc[i]!)
      if (i === start.blockIndex) {
        parts.push(text.slice(start.offset))
      } else if (i === end.blockIndex) {
        parts.push(text.slice(0, end.offset))
      } else {
        parts.push(text)
      }
    }
    return parts.join('\n')
  }

  selectWord(position: CursorPosition, doc: BlockNode[]): SelectionRange | null {
    const block = doc[position.blockIndex]
    if (!block) return null
    const text = blockToText(block)
    if (text.length === 0) return null

    let start = position.offset
    let end = position.offset

    // Expand left to word boundary
    while (start > 0 && /\w/.test(text[start - 1]!)) start--
    // Expand right to word boundary
    while (end < text.length && /\w/.test(text[end]!)) end++

    if (start === end) return null

    return {
      anchor: { blockIndex: position.blockIndex, offset: start },
      focus: { blockIndex: position.blockIndex, offset: end },
    }
  }

  selectBlock(blockIndex: number, doc: BlockNode[]): SelectionRange {
    const text = blockToText(doc[blockIndex]!)
    return {
      anchor: { blockIndex, offset: 0 },
      focus: { blockIndex, offset: text.length },
    }
  }
}
