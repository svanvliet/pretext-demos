/**
 * Document Outline Panel — displays a navigable list of headings
 * extracted from the document, with active-heading tracking.
 */
import type { BlockNode, HeadingNode, CursorPosition, SelectionRange } from '../core/types.ts'
import { inlineToText } from '../core/types.ts'
import { EditorState } from '../core/state.ts'

// ── Outline data ──

type OutlineItem = { text: string; level: number; blockIndex: number }

function extractHeadings(doc: BlockNode[]): OutlineItem[] {
  const items: OutlineItem[] = []
  for (let i = 0; i < doc.length; i++) {
    const block = doc[i]!
    if (block.type === 'heading') {
      items.push({
        text: inlineToText(block.children),
        level: block.level,
        blockIndex: i,
      })
    }
  }
  return items
}

/** Find the nearest heading at or before `blockIndex`. */
function findActiveHeading(items: OutlineItem[], blockIndex: number): number {
  let active = -1
  for (let i = 0; i < items.length; i++) {
    if (items[i]!.blockIndex <= blockIndex) {
      active = i
    } else {
      break
    }
  }
  return active
}

// ── Indentation in px per heading level ──

function indentForLevel(level: number): number {
  if (level === 1) return 0
  if (level === 2) return 16
  if (level === 3) return 32
  return 48 // H4-H6
}

// ── Panel ──

export class OutlinePanel {
  element: HTMLElement

  private headerEl: HTMLElement
  private listEl: HTMLElement
  private toggleBtn: HTMLButtonElement
  private items: OutlineItem[] = []
  private activeIdx = -1
  private collapsed = false
  private onScrollToBlock: (blockIndex: number) => void

  constructor(state: EditorState, onScrollToBlock: (blockIndex: number) => void) {
    this.onScrollToBlock = onScrollToBlock

    // Root container
    this.element = document.createElement('nav')
    this.element.className = 'ed-outline'
    this.element.setAttribute('aria-label', 'Document outline')

    // Header row
    this.headerEl = document.createElement('div')
    this.headerEl.className = 'ed-outline-header'

    this.toggleBtn = document.createElement('button')
    this.toggleBtn.className = 'ed-outline-toggle'
    this.toggleBtn.setAttribute('aria-label', 'Toggle outline')
    this.toggleBtn.textContent = '‹'
    this.toggleBtn.addEventListener('click', () => state.dispatch({ type: 'toggle-outline' }))

    const label = document.createElement('span')
    label.className = 'ed-outline-label'
    label.textContent = 'OUTLINE'

    this.headerEl.appendChild(label)
    this.headerEl.appendChild(this.toggleBtn)

    // Scrollable list
    this.listEl = document.createElement('ul')
    this.listEl.className = 'ed-outline-list'
    this.listEl.setAttribute('role', 'list')

    this.element.appendChild(this.headerEl)
    this.element.appendChild(this.listEl)

    // Initial render
    this.update(state.doc)
    if (!state.outlineOpen) {
      this.collapsed = true
      this.element.classList.add('collapsed')
      this.toggleBtn.textContent = '›'
    }

    // Listen for state events
    state.on('doc-change', ({ doc }) => this.update(doc))
    state.on('cursor-change', ({ cursor }) => this.setActiveHeading(cursor.blockIndex))
    state.on('outline-toggle', ({ open }) => {
      this.collapsed = !open
      this.element.classList.toggle('collapsed', this.collapsed)
      this.toggleBtn.textContent = this.collapsed ? '›' : '‹'
    })
  }

  /** Rebuild the heading list from the document. */
  update(doc: BlockNode[]): void {
    this.items = extractHeadings(doc)
    this.listEl.innerHTML = ''

    for (let i = 0; i < this.items.length; i++) {
      const item = this.items[i]!
      const li = document.createElement('li')
      li.className = 'ed-outline-item'
      li.dataset['level'] = String(item.level)
      li.style.paddingLeft = `${indentForLevel(item.level)}px`
      if (item.level === 1) li.style.fontWeight = 'bold'
      li.textContent = item.text || '(empty heading)'
      li.setAttribute('role', 'listitem')

      const idx = item.blockIndex
      li.addEventListener('click', () => this.onScrollToBlock(idx))

      if (i === this.activeIdx) li.classList.add('active')
      this.listEl.appendChild(li)
    }
  }

  /** Highlight the heading at or before `blockIndex`. */
  setActiveHeading(blockIndex: number): void {
    const newActive = findActiveHeading(this.items, blockIndex)
    if (newActive === this.activeIdx) return

    const children = this.listEl.children
    if (this.activeIdx >= 0 && this.activeIdx < children.length) {
      children[this.activeIdx]!.classList.remove('active')
    }
    this.activeIdx = newActive
    if (this.activeIdx >= 0 && this.activeIdx < children.length) {
      const el = children[this.activeIdx]!
      el.classList.add('active')
      // Scroll the active item into view within the list
      el.scrollIntoView({ block: 'nearest' })
    }
  }

  /** Toggle collapsed / expanded state. */
  toggle(): void {
    this.collapsed = !this.collapsed
    this.element.classList.toggle('collapsed', this.collapsed)
    this.toggleBtn.textContent = this.collapsed ? '›' : '‹'
  }

  isCollapsed(): boolean {
    return this.collapsed
  }
}
