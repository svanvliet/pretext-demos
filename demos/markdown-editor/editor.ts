/**
 * Editor Shell — wires all components together, manages layout and view modes.
 */
import { EditorState } from './core/state.ts'
import { BlockRenderer } from './rendering/renderer.ts'
import { CursorManager } from './rendering/cursor.ts'
import { SelectionManager } from './rendering/selection.ts'
import { InputHandler } from './rendering/input.ts'
import { Toolbar } from './ui/toolbar.ts'
import { SlashCommandMenu } from './ui/slash-commands.ts'
import { OutlinePanel } from './ui/outline.ts'
import { SourceView } from './ui/source-view.ts'
import { StatusBar } from './ui/status-bar.ts'
import type { ViewMode } from './core/types.ts'

export class Editor {
  private state: EditorState
  private renderer: BlockRenderer
  private cursor: CursorManager
  private selection: SelectionManager
  private input: InputHandler
  private toolbar: Toolbar
  private slashMenu: SlashCommandMenu
  private outline: OutlinePanel
  private sourceView: SourceView
  private statusBar: StatusBar

  // Layout containers
  private shell: HTMLElement
  private body: HTMLElement
  private canvasWrap: HTMLElement
  private canvas: HTMLElement
  private contentArea: HTMLElement

  constructor(container: HTMLElement, initialMarkdown: string) {
    this.state = new EditorState(initialMarkdown)

    // ── Build DOM structure ──
    this.shell = document.createElement('div')
    this.shell.className = 'ed-shell'
    this.shell.dataset['theme'] = this.state.theme

    // Toolbar
    this.toolbar = new Toolbar(this.state)
    this.shell.appendChild(this.toolbar.element)

    // Body (outline + canvas + source)
    this.body = document.createElement('div')
    this.body.className = 'ed-body'

    // Outline
    this.outline = new OutlinePanel(this.state, (blockIndex) => {
      this.scrollToBlock(blockIndex)
    })
    this.body.appendChild(this.outline.element)

    // Canvas wrapper (scrollable)
    this.canvasWrap = document.createElement('div')
    this.canvasWrap.className = 'ed-canvas-wrap'

    this.canvas = document.createElement('div')
    this.canvas.className = 'ed-canvas'
    this.canvas.setAttribute('tabindex', '0')

    // Dedicated content area for the renderer — siblings (cursor, textarea, slash menu) stay untouched
    this.contentArea = document.createElement('div')
    this.contentArea.className = 'ed-content-area'
    this.canvas.appendChild(this.contentArea)

    this.canvasWrap.appendChild(this.canvas)
    this.body.appendChild(this.canvasWrap)

    // Source view (hidden by default in WYSIWYG mode)
    this.sourceView = new SourceView(this.state)
    this.sourceView.element.style.display = 'none'
    this.body.appendChild(this.sourceView.element)

    this.shell.appendChild(this.body)

    // Status bar
    this.statusBar = new StatusBar(this.state)
    this.shell.appendChild(this.statusBar.element)

    container.appendChild(this.shell)

    // ── Initialize rendering ──
    const editorWidth = this.getEditorWidth()
    this.renderer = new BlockRenderer(this.contentArea, editorWidth)
    this.cursor = new CursorManager(this.state, this.renderer, this.canvas)
    this.selection = new SelectionManager(this.canvas)
    this.input = new InputHandler(this.state, this.cursor, this.selection, this.renderer, this.canvas)

    // Slash commands
    this.slashMenu = new SlashCommandMenu(this.state)
    this.canvas.appendChild(this.slashMenu.element)
    this.input.setSlashTrigger((x, y) => {
      const canvasRect = this.canvas.getBoundingClientRect()
      this.slashMenu.show(x - canvasRect.left, y - canvasRect.top)
    })

    // ── Bind events ──
    this.state.on('doc-change', () => {
      this.renderEditor()
    })

    this.state.on('cursor-change', () => {
      this.cursor.updatePosition()
      this.selection.updateHighlights(this.state.selection, this.state.doc, this.renderer)
      this.cursor.restartBlink()
    })

    this.state.on('view-mode-change', ({ mode }) => {
      this.applyViewMode(mode)
    })

    this.state.on('theme-change', ({ theme }) => {
      this.shell.dataset['theme'] = theme
    })

    // Resize
    const resizeObserver = new ResizeObserver(() => {
      const newWidth = this.getEditorWidth()
      this.renderer.setWidth(newWidth)
      this.renderEditor()
    })
    resizeObserver.observe(this.canvasWrap)

    // Canvas click focus
    this.canvas.addEventListener('mousedown', () => {
      requestAnimationFrame(() => this.input.focus())
    })

    // ── Initial render ──
    this.renderEditor()
    this.outline.update(this.state.doc)
    this.statusBar.update(this.state.doc)
    this.sourceView.setContent(this.state.getMarkdown())

    // Focus
    requestAnimationFrame(() => {
      this.input.focus()
      this.cursor.updatePosition()
    })
  }

  private getEditorWidth(): number {
    // Subtract canvas padding (48px each side)
    return Math.max(200, this.canvas.clientWidth - 96)
  }

  private renderEditor(): void {
    this.renderer.render(this.state.doc)
    this.cursor.updatePosition()
    this.selection.updateHighlights(this.state.selection, this.state.doc, this.renderer)
    this.outline.update(this.state.doc)
    this.statusBar.update(this.state.doc)

    // Update source view if in split mode
    if (this.state.viewMode === 'split') {
      this.sourceView.setContent(this.state.getMarkdown())
    }
  }

  private applyViewMode(mode: ViewMode): void {
    const wysiwygVisible = mode === 'wysiwyg' || mode === 'split'
    const sourceVisible = mode === 'source' || mode === 'split'

    this.canvasWrap.style.display = wysiwygVisible ? '' : 'none'
    this.sourceView.element.style.display = sourceVisible ? '' : 'none'

    this.toolbar.setEnabled(mode !== 'source')

    if (sourceVisible) {
      this.sourceView.setContent(this.state.getMarkdown())
    }

    if (wysiwygVisible) {
      requestAnimationFrame(() => {
        const width = this.getEditorWidth()
        this.renderer.setWidth(width)
        this.renderEditor()
        this.input.focus()
      })
    } else {
      this.sourceView.focus()
    }
  }

  private scrollToBlock(blockIndex: number): void {
    const block = this.state.doc[blockIndex]
    if (!block) return
    const el = this.renderer.getBlockElement(block.id)
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }
    this.state.cursor = { blockIndex, offset: 0 }
    this.state.selection = null
    this.state.emit('cursor-change', { cursor: this.state.cursor, selection: null })
  }

  // ── Public API ──

  getMarkdown(): string {
    return this.state.getMarkdown()
  }

  setMarkdown(md: string): void {
    this.state.setMarkdown(md)
  }

  focus(): void {
    this.input.focus()
  }
}
