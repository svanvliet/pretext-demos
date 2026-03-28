/**
 * Cursor Manager — custom caret rendering, movement, and hit testing.
 */
import type { EditorState } from '../core/state.ts'
import type { CursorPosition, BlockNode } from '../core/types.ts'
import { inlineToText, isTextBlock, blockToText } from '../core/types.ts'
import { BlockRenderer, getLineHeightForBlock } from './renderer.ts'

export class CursorManager {
  private caretEl: HTMLDivElement
  private state: EditorState
  private renderer: BlockRenderer

  constructor(state: EditorState, renderer: BlockRenderer, container: HTMLElement) {
    this.state = state
    this.renderer = renderer

    this.caretEl = document.createElement('div')
    this.caretEl.className = 'ed-cursor'
    container.appendChild(this.caretEl)
  }

  /** Update caret position in DOM based on current cursor state. */
  updatePosition(): void {
    const { blockIndex, offset } = this.state.cursor
    const block = this.state.doc[blockIndex]
    if (!block) { this.hide(); return }

    const rendered = this.renderer.getRenderedBlock(block.id)
    if (!rendered) { this.hide(); return }

    const blockEl = rendered.element
    const blockRect = blockEl.getBoundingClientRect()
    const containerRect = blockEl.parentElement?.getBoundingClientRect()
    if (!containerRect) { this.hide(); return }

    const lineHeight = getLineHeightForBlock(block)
    const lines = rendered.lines

    if (lines.length === 0) {
      // Empty block or non-text block
      this.caretEl.style.left = `${blockRect.left - containerRect.left}px`
      this.caretEl.style.top = `${blockRect.top - containerRect.top}px`
      this.caretEl.style.height = `${lineHeight}px`
      this.show()
      return
    }

    // Find which line contains the cursor offset
    let lineIndex = 0
    let charsSoFar = 0
    for (let i = 0; i < lines.length; i++) {
      const lineLen = lines[i]!.text.length
      if (charsSoFar + lineLen >= offset || i === lines.length - 1) {
        lineIndex = i
        break
      }
      charsSoFar += lineLen
    }

    const line = lines[lineIndex]!
    const offsetInLine = offset - line.charOffset

    // Use a Range to measure the pixel position of the cursor within the rendered line
    const lineEl = blockEl.children[lineIndex] as HTMLElement | undefined
    if (!lineEl) {
      this.caretEl.style.left = `${blockRect.left - containerRect.left}px`
      this.caretEl.style.top = `${blockRect.top - containerRect.top + line.y}px`
      this.caretEl.style.height = `${lineHeight}px`
      this.show()
      return
    }

    const pixelX = this.measureOffsetInElement(lineEl, offsetInLine)
    const lineRect = lineEl.getBoundingClientRect()

    this.caretEl.style.left = `${lineRect.left - containerRect.left + pixelX}px`
    this.caretEl.style.top = `${lineRect.top - containerRect.top}px`
    this.caretEl.style.height = `${lineHeight}px`
    this.show()
  }

  /**
   * Measure the pixel X offset of a character position within a DOM element.
   * Walks text nodes using a Range.
   */
  private measureOffsetInElement(el: HTMLElement, charOffset: number): number {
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

    // Past end — return full width
    return el.getBoundingClientRect().width
  }

  /** Hit test: given a click position, find the document cursor. */
  hitTest(clientX: number, clientY: number): CursorPosition {
    const doc = this.state.doc

    // Find which block was clicked
    for (let blockIndex = 0; blockIndex < doc.length; blockIndex++) {
      const block = doc[blockIndex]!
      const rendered = this.renderer.getRenderedBlock(block.id)
      if (!rendered) continue

      const blockEl = rendered.element
      const rect = blockEl.getBoundingClientRect()

      if (clientY >= rect.top && clientY <= rect.bottom) {
        // Found the block — now find the line
        const lines = rendered.lines
        const lineHeight = getLineHeightForBlock(block)

        for (let i = 0; i < lines.length; i++) {
          const lineTop = rect.top + lines[i]!.y
          if (clientY >= lineTop && clientY < lineTop + lineHeight) {
            // Found the line — find the character
            const lineEl = blockEl.children[i] as HTMLElement | undefined
            if (!lineEl) return { blockIndex, offset: lines[i]!.charOffset }

            const charOffset = this.hitTestLine(lineEl, clientX, lines[i]!.text.length)
            return { blockIndex, offset: lines[i]!.charOffset + charOffset }
          }
        }

        // Click below last line — position at end of block
        const text = blockToText(block)
        return { blockIndex, offset: text.length }
      }
    }

    // Click below all blocks — position at end of last block
    if (doc.length > 0) {
      const lastBlock = doc[doc.length - 1]!
      return { blockIndex: doc.length - 1, offset: blockToText(lastBlock).length }
    }

    return { blockIndex: 0, offset: 0 }
  }

  /** Hit test within a line element — find closest character boundary. */
  private hitTestLine(lineEl: HTMLElement, clientX: number, textLen: number): number {
    const lineRect = lineEl.getBoundingClientRect()
    if (clientX <= lineRect.left) return 0
    if (clientX >= lineRect.right) return textLen

    // Binary search for the closest character
    let lo = 0
    let hi = textLen

    while (lo < hi) {
      const mid = Math.floor((lo + hi) / 2)
      const px = this.measureOffsetInElement(lineEl, mid)
      if (lineRect.left + px < clientX) {
        lo = mid + 1
      } else {
        hi = mid
      }
    }

    return lo
  }

  // ── Cursor movement ──

  moveLeft(): CursorPosition {
    const { blockIndex, offset } = this.state.cursor
    if (offset > 0) {
      return { blockIndex, offset: offset - 1 }
    }
    if (blockIndex > 0) {
      const prevBlock = this.state.doc[blockIndex - 1]!
      return { blockIndex: blockIndex - 1, offset: blockToText(prevBlock).length }
    }
    return this.state.cursor
  }

  moveRight(): CursorPosition {
    const { blockIndex, offset } = this.state.cursor
    const block = this.state.doc[blockIndex]
    if (!block) return this.state.cursor
    const textLen = blockToText(block).length
    if (offset < textLen) {
      return { blockIndex, offset: offset + 1 }
    }
    if (blockIndex < this.state.doc.length - 1) {
      return { blockIndex: blockIndex + 1, offset: 0 }
    }
    return this.state.cursor
  }

  moveUp(): CursorPosition {
    const { blockIndex, offset } = this.state.cursor
    const block = this.state.doc[blockIndex]
    if (!block) return this.state.cursor

    const rendered = this.renderer.getRenderedBlock(block.id)
    if (!rendered || rendered.lines.length === 0) {
      if (blockIndex > 0) {
        const prevBlock = this.state.doc[blockIndex - 1]!
        return { blockIndex: blockIndex - 1, offset: blockToText(prevBlock).length }
      }
      return this.state.cursor
    }

    // Find current line
    let lineIdx = 0
    for (let i = 0; i < rendered.lines.length; i++) {
      if (rendered.lines[i]!.charOffset + rendered.lines[i]!.text.length >= offset) {
        lineIdx = i
        break
      }
    }

    if (lineIdx > 0) {
      // Move to previous line in same block
      const prevLine = rendered.lines[lineIdx - 1]!
      const offsetInLine = offset - rendered.lines[lineIdx]!.charOffset
      return { blockIndex, offset: prevLine.charOffset + Math.min(offsetInLine, prevLine.text.length) }
    }

    // Move to last line of previous block
    if (blockIndex > 0) {
      const prevBlock = this.state.doc[blockIndex - 1]!
      const prevRendered = this.renderer.getRenderedBlock(prevBlock.id)
      if (prevRendered && prevRendered.lines.length > 0) {
        const lastLine = prevRendered.lines[prevRendered.lines.length - 1]!
        const offsetInLine = offset - rendered.lines[0]!.charOffset
        return { blockIndex: blockIndex - 1, offset: lastLine.charOffset + Math.min(offsetInLine, lastLine.text.length) }
      }
      return { blockIndex: blockIndex - 1, offset: blockToText(prevBlock).length }
    }

    return { blockIndex, offset: 0 }
  }

  moveDown(): CursorPosition {
    const { blockIndex, offset } = this.state.cursor
    const block = this.state.doc[blockIndex]
    if (!block) return this.state.cursor

    const rendered = this.renderer.getRenderedBlock(block.id)
    if (!rendered || rendered.lines.length === 0) {
      if (blockIndex < this.state.doc.length - 1) {
        return { blockIndex: blockIndex + 1, offset: 0 }
      }
      return this.state.cursor
    }

    // Find current line
    let lineIdx = 0
    for (let i = 0; i < rendered.lines.length; i++) {
      if (rendered.lines[i]!.charOffset + rendered.lines[i]!.text.length >= offset) {
        lineIdx = i
        break
      }
    }

    if (lineIdx < rendered.lines.length - 1) {
      // Move to next line in same block
      const nextLine = rendered.lines[lineIdx + 1]!
      const offsetInLine = offset - rendered.lines[lineIdx]!.charOffset
      return { blockIndex, offset: nextLine.charOffset + Math.min(offsetInLine, nextLine.text.length) }
    }

    // Move to first line of next block
    if (blockIndex < this.state.doc.length - 1) {
      const nextBlock = this.state.doc[blockIndex + 1]!
      const nextRendered = this.renderer.getRenderedBlock(nextBlock.id)
      if (nextRendered && nextRendered.lines.length > 0) {
        const currentLine = rendered.lines[lineIdx]!
        const offsetInLine = offset - currentLine.charOffset
        const firstLine = nextRendered.lines[0]!
        return { blockIndex: blockIndex + 1, offset: firstLine.charOffset + Math.min(offsetInLine, firstLine.text.length) }
      }
      return { blockIndex: blockIndex + 1, offset: 0 }
    }

    return { blockIndex, offset: blockToText(block).length }
  }

  show(): void { this.caretEl.style.display = '' }
  hide(): void { this.caretEl.style.display = 'none' }

  restartBlink(): void {
    this.caretEl.style.animation = 'none'
    // Force reflow
    void this.caretEl.offsetHeight
    this.caretEl.style.animation = ''
  }
}
