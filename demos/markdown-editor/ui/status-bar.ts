/**
 * StatusBar — displays word count and character count at the bottom of the editor.
 * Listens for `doc-change` events and debounces updates.
 */
import type { BlockNode } from '../core/types.ts'
import { blockToText } from '../core/types.ts'
import { EditorState } from '../core/state.ts'

function formatNumber(n: number): string {
  return n.toLocaleString('en-US')
}

function computeStats(doc: BlockNode[]): { words: number; chars: number } {
  const text = doc.map(blockToText).join('\n')
  const chars = text.length
  const words = text.split(/\s+/).filter(Boolean).length
  return { words, chars }
}

export class StatusBar {
  element: HTMLElement

  private wordEl: HTMLSpanElement
  private charEl: HTMLSpanElement
  private debounceTimer: ReturnType<typeof setTimeout> | null = null

  constructor(private state: EditorState) {
    this.element = document.createElement('div')
    this.element.className = 'ed-status-bar'

    const left = document.createElement('div')
    left.className = 'ed-status-left'

    this.wordEl = document.createElement('span')
    this.wordEl.className = 'ed-status-item'

    this.charEl = document.createElement('span')
    this.charEl.className = 'ed-status-item'

    left.appendChild(this.wordEl)
    left.appendChild(this.charEl)
    this.element.appendChild(left)

    // Initial render
    this.update(this.state.doc)

    // Listen for changes with debounce
    this.state.on('doc-change', ({ doc }) => {
      if (this.debounceTimer !== null) {
        clearTimeout(this.debounceTimer)
      }
      this.debounceTimer = setTimeout(() => {
        this.update(doc)
        this.debounceTimer = null
      }, 100)
    })
  }

  update(doc: BlockNode[]): void {
    const { words, chars } = computeStats(doc)
    this.wordEl.textContent = `${formatNumber(words)} words`
    this.charEl.textContent = `${formatNumber(chars)} chars`
  }
}
