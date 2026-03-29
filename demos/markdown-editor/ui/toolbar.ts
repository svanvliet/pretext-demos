/**
 * Formatting Toolbar — buttons for block types, inline formatting, lists, inserts, and history.
 */
import type { EditorCommand, BlockNode, InlineNode, HeadingNode } from '../core/types.ts'
import { isTextBlock } from '../core/types.ts'
import type { EditorState } from '../core/state.ts'

// ── Helpers ──

/** Walk an inline tree and collect the format wrappers active at a character offset. */
function activeFormatsAt(nodes: InlineNode[], offset: number): Set<string> {
  const formats = new Set<string>()
  let pos = 0

  function walk(node: InlineNode, parents: string[]): boolean {
    switch (node.type) {
      case 'text': {
        const end = pos + node.text.length
        if (offset >= pos && offset < end) {
          for (const p of parents) formats.add(p)
          return true
        }
        pos = end
        return false
      }
      case 'code': {
        const end = pos + node.text.length
        if (offset >= pos && offset < end) {
          formats.add('code')
          for (const p of parents) formats.add(p)
          return true
        }
        pos = end
        return false
      }
      case 'line-break': {
        if (offset === pos) {
          for (const p of parents) formats.add(p)
          return true
        }
        pos += 1
        return false
      }
      case 'bold':
      case 'italic':
      case 'strikethrough':
      case 'link': {
        const next = [...parents, node.type]
        for (const child of node.children) {
          if (walk(child, next)) return true
        }
        return false
      }
    }
  }

  for (const node of nodes) {
    if (walk(node, [])) break
  }
  return formats
}

// ── Button descriptor ──

type ToolbarItem =
  | { kind: 'button'; label: string; title: string; command: EditorCommand | null; format?: string }
  | { kind: 'separator' }

// ── Toolbar ──

export class Toolbar {
  element: HTMLElement

  private state: EditorState
  private buttons: Map<string, HTMLButtonElement> = new Map()
  private headingSelect!: HTMLSelectElement
  private undoBtn!: HTMLButtonElement
  private redoBtn!: HTMLButtonElement
  private enabled = true

  constructor(state: EditorState) {
    this.state = state
    this.element = this.build()

    // Listen to state changes
    state.on('doc-change', () => this.update())
    state.on('cursor-change', () => this.update())
  }

  // ── Public API ──

  update(): void {
    this.updateHeadingSelect()
    this.updateInlineButtons()
    this.updateHistoryButtons()
  }

  setEnabled(enabled: boolean): void {
    this.enabled = enabled
    const buttons = this.element.querySelectorAll<HTMLButtonElement>('.ed-toolbar-btn')
    for (const btn of buttons) {
      btn.disabled = !enabled
    }
    this.headingSelect.disabled = !enabled
    if (enabled) this.update()
  }

  // ── Build DOM ──

  private build(): HTMLElement {
    const bar = document.createElement('div')
    bar.className = 'ed-toolbar'
    bar.setAttribute('role', 'toolbar')

    // Group 1: Block type dropdown
    bar.appendChild(this.buildHeadingGroup())
    bar.appendChild(this.sep())

    // Group 2: Inline formatting
    bar.appendChild(this.buildGroup(this.inlineItems()))
    bar.appendChild(this.sep())

    // Group 3: Lists
    bar.appendChild(this.buildGroup(this.listItems()))
    bar.appendChild(this.sep())

    // Group 4: Insert
    bar.appendChild(this.buildGroup(this.insertItems()))
    bar.appendChild(this.sep())

    // Group 5: History
    bar.appendChild(this.buildHistoryGroup())
    bar.appendChild(this.sep())

    // Group 6: View mode + theme
    bar.appendChild(this.buildViewGroup())

    return bar
  }

  private sep(): HTMLElement {
    const el = document.createElement('span')
    el.className = 'ed-toolbar-sep'
    return el
  }

  // ── Heading dropdown ──

  private buildHeadingGroup(): HTMLElement {
    const group = document.createElement('span')
    group.className = 'ed-toolbar-group'

    const select = document.createElement('select')
    select.className = 'ed-toolbar-select'
    select.title = 'Block type'

    const options: [string, string, number | undefined][] = [
      ['Paragraph', 'paragraph', undefined],
      ['Heading 1', 'heading', 1],
      ['Heading 2', 'heading', 2],
      ['Heading 3', 'heading', 3],
      ['Heading 4', 'heading', 4],
      ['Heading 5', 'heading', 5],
      ['Heading 6', 'heading', 6],
    ]

    for (const [label, blockType, level] of options) {
      const opt = document.createElement('option')
      opt.textContent = label
      opt.value = level !== undefined ? `${blockType}:${level}` : blockType
      select.appendChild(opt)
    }

    select.addEventListener('change', () => {
      const val = select.value
      if (val === 'paragraph') {
        this.state.dispatch({ type: 'set-block-type', blockType: 'paragraph' })
      } else {
        const [blockType, levelStr] = val.split(':')
        this.state.dispatch({ type: 'set-block-type', blockType: blockType!, level: Number(levelStr) })
      }
    })

    this.headingSelect = select
    group.appendChild(select)
    return group
  }

  // ── Inline buttons ──

  private inlineItems(): ToolbarItem[] {
    return [
      { kind: 'button', label: 'B', title: 'Bold', command: { type: 'toggle-inline', format: 'bold' }, format: 'bold' },
      { kind: 'button', label: 'I', title: 'Italic', command: { type: 'toggle-inline', format: 'italic' }, format: 'italic' },
      { kind: 'button', label: 'U', title: 'Underline', command: null },
      { kind: 'button', label: 'S', title: 'Strikethrough', command: { type: 'toggle-inline', format: 'strikethrough' }, format: 'strikethrough' },
      { kind: 'button', label: '<>', title: 'Inline Code', command: { type: 'toggle-inline', format: 'code' }, format: 'code' },
      { kind: 'button', label: '🖊', title: 'Highlight', command: null },
    ]
  }

  // ── List buttons ──

  private listItems(): ToolbarItem[] {
    return [
      { kind: 'button', label: '•', title: 'Bullet List', command: { type: 'set-block-type', blockType: 'bullet-list' } },
      { kind: 'button', label: '1.', title: 'Ordered List', command: { type: 'set-block-type', blockType: 'ordered-list' } },
      { kind: 'button', label: '☑', title: 'Toggle List', command: null },
    ]
  }

  // ── Insert buttons ──

  private insertItems(): ToolbarItem[] {
    return [
      { kind: 'button', label: '❝', title: 'Blockquote', command: { type: 'set-block-type', blockType: 'blockquote' } },
      { kind: 'button', label: '☐', title: 'Callout', command: null },
      { kind: 'button', label: '—', title: 'Horizontal Rule', command: { type: 'insert-block', block: { type: 'horizontal-rule', id: '' }, afterIndex: this.state.cursor.blockIndex } },
      { kind: 'button', label: '⊞', title: 'Table', command: null },
      { kind: 'button', label: '🔗', title: 'Link', command: null },
      { kind: 'button', label: '🖼', title: 'Image', command: null },
    ]
  }

  // ── History buttons ──

  private buildHistoryGroup(): HTMLElement {
    const group = document.createElement('span')
    group.className = 'ed-toolbar-group'

    this.undoBtn = this.makeButton('↶', 'Undo', { type: 'undo' })
    this.redoBtn = this.makeButton('↷', 'Redo', { type: 'redo' })

    group.appendChild(this.undoBtn)
    group.appendChild(this.redoBtn)
    return group
  }

  // ── View mode / theme buttons ──

  private viewModeBtn!: HTMLButtonElement
  private themeBtn!: HTMLButtonElement
  private outlineBtn!: HTMLButtonElement

  private buildViewGroup(): HTMLElement {
    const group = document.createElement('span')
    group.className = 'ed-toolbar-group'

    this.outlineBtn = document.createElement('button')
    this.outlineBtn.className = 'ed-toolbar-btn active'
    this.outlineBtn.textContent = '☰'
    this.outlineBtn.title = 'Toggle outline'
    this.outlineBtn.addEventListener('click', () => {
      this.state.dispatch({ type: 'toggle-outline' })
      this.outlineBtn.classList.toggle('active')
    })
    group.appendChild(this.outlineBtn)

    this.viewModeBtn = document.createElement('button')
    this.viewModeBtn.className = 'ed-toolbar-btn'
    this.viewModeBtn.textContent = 'Md'
    this.viewModeBtn.title = 'Cycle view: WYSIWYG → Source → Split (Cmd+Shift+M)'
    this.viewModeBtn.addEventListener('click', () => {
      const modes: Array<'wysiwyg' | 'source' | 'split'> = ['wysiwyg', 'source', 'split']
      const idx = modes.indexOf(this.state.viewMode)
      this.state.dispatch({ type: 'set-view-mode', mode: modes[(idx + 1) % 3]! })
    })
    group.appendChild(this.viewModeBtn)

    this.themeBtn = document.createElement('button')
    this.themeBtn.className = 'ed-toolbar-btn'
    this.themeBtn.textContent = '☀'
    this.themeBtn.title = 'Toggle dark/light theme'
    this.themeBtn.addEventListener('click', () => {
      this.state.dispatch({ type: 'toggle-theme' })
      this.themeBtn.textContent = this.state.theme === 'dark' ? '🌙' : '☀'
    })
    group.appendChild(this.themeBtn)

    // Update view mode label on change
    this.state.on('view-mode-change', ({ mode }) => {
      const labels: Record<string, string> = { wysiwyg: 'Md', source: '{ }', split: '⊞' }
      this.viewModeBtn.textContent = labels[mode] ?? 'Md'
    })

    return group
  }

  // ── Generic group builder ──

  private buildGroup(items: ToolbarItem[]): HTMLElement {
    const group = document.createElement('span')
    group.className = 'ed-toolbar-group'

    for (const item of items) {
      if (item.kind === 'separator') {
        group.appendChild(this.sep())
        continue
      }

      const btn = this.makeButton(item.label, item.title, item.command)
      if (item.format) {
        this.buttons.set(item.format, btn)
      }
      group.appendChild(btn)
    }

    return group
  }

  private makeButton(label: string, title: string, command: EditorCommand | null): HTMLButtonElement {
    const btn = document.createElement('button')
    btn.type = 'button'
    btn.className = 'ed-toolbar-btn'
    btn.title = title
    btn.textContent = label

    if (command) {
      btn.addEventListener('click', (e) => {
        e.preventDefault()
        // For insert-block, recompute afterIndex at click time
        if (command.type === 'insert-block') {
          this.state.dispatch({
            ...command,
            afterIndex: this.state.cursor.blockIndex,
          })
        } else {
          this.state.dispatch(command)
        }
      })
    }

    return btn
  }

  // ── State-driven updates ──

  private updateHeadingSelect(): void {
    const block = this.state.doc[this.state.cursor.blockIndex]
    if (!block) return

    if (block.type === 'heading') {
      this.headingSelect.value = `heading:${(block as HeadingNode).level}`
    } else if (block.type === 'paragraph') {
      this.headingSelect.value = 'paragraph'
    }
  }

  private updateInlineButtons(): void {
    const block = this.state.doc[this.state.cursor.blockIndex]
    if (!block || !isTextBlock(block)) {
      // Clear all active states when not in a text block
      for (const btn of this.buttons.values()) {
        btn.classList.remove('active')
      }
      return
    }

    const formats = activeFormatsAt(block.children, this.state.cursor.offset)

    for (const [format, btn] of this.buttons) {
      btn.classList.toggle('active', formats.has(format))
    }
  }

  private updateHistoryButtons(): void {
    this.undoBtn.disabled = !this.enabled || !this.state.history.canUndo()
    this.redoBtn.disabled = !this.enabled || !this.state.history.canRedo()
  }
}
