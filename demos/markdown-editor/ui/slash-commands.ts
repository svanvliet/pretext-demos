/**
 * Slash Command Menu — floating command palette triggered by typing "/".
 */
import type { EditorCommand } from '../core/types.ts'
import { EditorState } from '../core/state.ts'

// ── Command definitions ──

type SlashCommand = {
  icon: string
  title: string
  description: string
  command: EditorCommand
}

const COMMANDS: SlashCommand[] = [
  { icon: '¶', title: 'Paragraph', description: 'Plain text block', command: { type: 'set-block-type', blockType: 'paragraph' } },
  { icon: 'H1', title: 'Heading 1', description: 'Large heading', command: { type: 'set-block-type', blockType: 'heading', level: 1 } },
  { icon: 'H2', title: 'Heading 2', description: 'Medium heading', command: { type: 'set-block-type', blockType: 'heading', level: 2 } },
  { icon: 'H3', title: 'Heading 3', description: 'Small heading', command: { type: 'set-block-type', blockType: 'heading', level: 3 } },
  { icon: '•', title: 'Bullet List', description: 'Unordered list', command: { type: 'set-block-type', blockType: 'bullet-list' } },
  { icon: '1.', title: 'Numbered List', description: 'Ordered list', command: { type: 'set-block-type', blockType: 'ordered-list' } },
  { icon: '❝', title: 'Blockquote', description: 'Indented quote', command: { type: 'set-block-type', blockType: 'blockquote' } },
  { icon: '{ }', title: 'Code Block', description: 'Fenced code', command: { type: 'set-block-type', blockType: 'code-block' } },
  { icon: '—', title: 'Horizontal Rule', description: 'Divider line', command: { type: 'set-block-type', blockType: 'horizontal-rule' } },
]

// ── Inject styles once ──

let stylesInjected = false

function injectStyles(): void {
  if (stylesInjected) return
  stylesInjected = true

  const css = `
.ed-slash-menu {
  position: fixed;
  z-index: 9999;
  width: 280px;
  max-height: 320px;
  overflow-y: auto;
  background: #fff;
  border-radius: 12px;
  box-shadow: 0 4px 24px rgba(0, 0, 0, 0.12), 0 1px 4px rgba(0, 0, 0, 0.08);
  padding: 6px;
  display: none;
  font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
}

.ed-slash-item {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 6px 8px;
  border-radius: 8px;
  cursor: pointer;
  transition: background 0.1s;
}

.ed-slash-item:hover {
  background: #f0f5ff;
}

.ed-slash-item.selected {
  background: #e0ecff;
}

.ed-slash-icon {
  width: 32px;
  height: 32px;
  border-radius: 6px;
  background: #f3f4f6;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 13px;
  font-weight: 600;
  color: #374151;
  flex-shrink: 0;
  line-height: 1;
}

.ed-slash-text {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.ed-slash-title {
  font-size: 14px;
  font-weight: 600;
  color: #1f2937;
  line-height: 1.3;
}

.ed-slash-desc {
  font-size: 12px;
  color: #9ca3af;
  line-height: 1.3;
}
`
  const style = document.createElement('style')
  style.textContent = css
  document.head.appendChild(style)
}

// ── SlashCommandMenu ──

export class SlashCommandMenu {
  element: HTMLElement
  private state: EditorState
  private filtered: SlashCommand[] = []
  private selectedIndex = 0

  constructor(state: EditorState) {
    this.state = state
    injectStyles()

    this.element = document.createElement('div')
    this.element.className = 'ed-slash-menu'
    document.body.appendChild(this.element)

    this.filtered = [...COMMANDS]
    this.renderItems()
  }

  show(x: number, y: number): void {
    this.filtered = [...COMMANDS]
    this.selectedIndex = 0
    this.renderItems()
    this.element.style.left = `${x}px`
    this.element.style.top = `${y}px`
    this.element.style.display = 'block'
  }

  hide(): void {
    this.element.style.display = 'none'
  }

  isVisible(): boolean {
    return this.element.style.display !== 'none'
  }

  filter(query: string): void {
    const q = query.toLowerCase()
    this.filtered = COMMANDS.filter(cmd => cmd.title.toLowerCase().includes(q))

    if (this.filtered.length === 0) {
      this.hide()
      return
    }

    this.selectedIndex = 0
    this.renderItems()
  }

  moveSelection(delta: number): void {
    if (this.filtered.length === 0) return
    this.selectedIndex = (this.selectedIndex + delta + this.filtered.length) % this.filtered.length
    this.updateSelection()
    this.scrollSelectedIntoView()
  }

  executeSelected(): void {
    const cmd = this.filtered[this.selectedIndex]
    if (!cmd) return
    this.hide()
    this.state.dispatch(cmd.command)
  }

  // ── Private rendering helpers ──

  private renderItems(): void {
    this.element.innerHTML = ''

    for (let i = 0; i < this.filtered.length; i++) {
      const cmd = this.filtered[i]!
      const row = document.createElement('div')
      row.className = `ed-slash-item${i === this.selectedIndex ? ' selected' : ''}`
      row.dataset.index = String(i)

      row.innerHTML = `
        <div class="ed-slash-icon">${escapeHtml(cmd.icon)}</div>
        <div class="ed-slash-text">
          <span class="ed-slash-title">${escapeHtml(cmd.title)}</span>
          <span class="ed-slash-desc">${escapeHtml(cmd.description)}</span>
        </div>`

      row.addEventListener('mouseenter', () => {
        this.selectedIndex = i
        this.updateSelection()
      })

      row.addEventListener('click', (e) => {
        e.preventDefault()
        this.selectedIndex = i
        this.executeSelected()
      })

      this.element.appendChild(row)
    }
  }

  private updateSelection(): void {
    const items = this.element.querySelectorAll('.ed-slash-item')
    items.forEach((el, i) => {
      el.classList.toggle('selected', i === this.selectedIndex)
    })
  }

  private scrollSelectedIntoView(): void {
    const selected = this.element.querySelector('.ed-slash-item.selected')
    selected?.scrollIntoView({ block: 'nearest' })
  }
}

// ── Utility ──

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}
