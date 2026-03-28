/**
 * Input Handler — hidden textarea for keyboard/IME capture + mouse events.
 */
import type { EditorState } from '../core/state.ts'
import type { CursorPosition } from '../core/types.ts'
import { blockToText, isTextBlock } from '../core/types.ts'
import { CursorManager } from './cursor.ts'
import { SelectionManager } from './selection.ts'
import { BlockRenderer } from './renderer.ts'

export class InputHandler {
  private textarea: HTMLTextAreaElement
  private state: EditorState
  private cursor: CursorManager
  private selection: SelectionManager
  private renderer: BlockRenderer
  private canvas: HTMLElement
  private composing = false
  private mouseDown = false
  private onSlashTrigger: ((x: number, y: number) => void) | null = null

  constructor(
    state: EditorState,
    cursor: CursorManager,
    selection: SelectionManager,
    renderer: BlockRenderer,
    canvas: HTMLElement
  ) {
    this.state = state
    this.cursor = cursor
    this.selection = selection
    this.renderer = renderer
    this.canvas = canvas

    // Hidden textarea for input capture
    this.textarea = document.createElement('textarea')
    this.textarea.className = 'ed-hidden-input'
    this.textarea.setAttribute('autocomplete', 'off')
    this.textarea.setAttribute('autocorrect', 'off')
    this.textarea.setAttribute('autocapitalize', 'off')
    this.textarea.setAttribute('spellcheck', 'false')
    this.textarea.setAttribute('aria-label', 'Editor input')
    canvas.appendChild(this.textarea)

    this.bindEvents()
  }

  setSlashTrigger(handler: (x: number, y: number) => void): void {
    this.onSlashTrigger = handler
  }

  focus(): void {
    this.textarea.focus()
  }

  blur(): void {
    this.textarea.blur()
  }

  private bindEvents(): void {
    this.textarea.addEventListener('keydown', this.onKeyDown.bind(this))
    this.textarea.addEventListener('beforeinput', this.onBeforeInput.bind(this))
    this.textarea.addEventListener('compositionstart', () => { this.composing = true })
    this.textarea.addEventListener('compositionend', () => {
      this.composing = false
      // Process the composed text
      const text = this.textarea.value
      if (text) {
        this.state.dispatch({ type: 'insert-text', text })
        this.textarea.value = ''
      }
    })

    this.textarea.addEventListener('copy', this.onCopy.bind(this))
    this.textarea.addEventListener('cut', this.onCut.bind(this))
    this.textarea.addEventListener('paste', this.onPaste.bind(this))

    this.canvas.addEventListener('mousedown', this.onMouseDown.bind(this))
    this.canvas.addEventListener('mousemove', this.onMouseMove.bind(this))
    window.addEventListener('mouseup', this.onMouseUp.bind(this))
    this.canvas.addEventListener('dblclick', this.onDblClick.bind(this))
  }

  private onKeyDown(e: KeyboardEvent): void {
    if (this.composing) return

    const mod = e.metaKey || e.ctrlKey

    // ── Shortcuts ──
    if (mod && e.key === 'z' && e.shiftKey) {
      e.preventDefault()
      this.state.dispatch({ type: 'redo' })
      return
    }
    if (mod && e.key === 'z') {
      e.preventDefault()
      this.state.dispatch({ type: 'undo' })
      return
    }
    if (mod && e.key === 'b') {
      e.preventDefault()
      this.state.dispatch({ type: 'toggle-inline', format: 'bold' })
      return
    }
    if (mod && e.key === 'i') {
      e.preventDefault()
      this.state.dispatch({ type: 'toggle-inline', format: 'italic' })
      return
    }
    if (mod && e.key === 'e') {
      e.preventDefault()
      this.state.dispatch({ type: 'toggle-inline', format: 'code' })
      return
    }
    if (mod && e.key === 'a') {
      e.preventDefault()
      this.state.dispatch({ type: 'select-all' })
      return
    }
    if (mod && e.shiftKey && e.key === 'M') {
      e.preventDefault()
      const modes: Array<'wysiwyg' | 'source' | 'split'> = ['wysiwyg', 'source', 'split']
      const idx = modes.indexOf(this.state.viewMode)
      this.state.dispatch({ type: 'set-view-mode', mode: modes[(idx + 1) % 3]! })
      return
    }

    // ── Navigation ──
    if (e.key === 'ArrowLeft') {
      e.preventDefault()
      const newPos = this.cursor.moveLeft()
      this.updateCursorWithShift(newPos, e.shiftKey)
      return
    }
    if (e.key === 'ArrowRight') {
      e.preventDefault()
      const newPos = this.cursor.moveRight()
      this.updateCursorWithShift(newPos, e.shiftKey)
      return
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault()
      const newPos = this.cursor.moveUp()
      this.updateCursorWithShift(newPos, e.shiftKey)
      return
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      const newPos = this.cursor.moveDown()
      this.updateCursorWithShift(newPos, e.shiftKey)
      return
    }
    if (e.key === 'Home') {
      e.preventDefault()
      this.updateCursorWithShift({ blockIndex: this.state.cursor.blockIndex, offset: 0 }, e.shiftKey)
      return
    }
    if (e.key === 'End') {
      e.preventDefault()
      const block = this.state.doc[this.state.cursor.blockIndex]
      if (block) {
        const len = blockToText(block).length
        this.updateCursorWithShift({ blockIndex: this.state.cursor.blockIndex, offset: len }, e.shiftKey)
      }
      return
    }

    // ── Editing ──
    if (e.key === 'Enter') {
      e.preventDefault()
      this.state.dispatch({ type: 'split-block' })
      return
    }
    if (e.key === 'Backspace') {
      e.preventDefault()
      if (this.state.selection) {
        this.state.dispatch({ type: 'delete-text', direction: 'backward' })
      } else if (this.state.cursor.offset === 0) {
        this.state.dispatch({ type: 'merge-block-backward' })
      } else {
        this.state.dispatch({ type: 'delete-text', direction: 'backward' })
      }
      return
    }
    if (e.key === 'Delete') {
      e.preventDefault()
      this.state.dispatch({ type: 'delete-text', direction: 'forward' })
      return
    }
    if (e.key === 'Tab') {
      e.preventDefault()
      this.state.dispatch({ type: 'insert-text', text: '\t' })
      return
    }
    if (e.key === 'Escape') {
      e.preventDefault()
      this.state.selection = null
      this.state.emit('cursor-change', { cursor: this.state.cursor, selection: null })
      return
    }
  }

  private onBeforeInput(e: InputEvent): void {
    if (this.composing) return
    if (e.inputType === 'insertText' && e.data) {
      e.preventDefault()

      // Check for slash command trigger
      if (e.data === '/') {
        const block = this.state.doc[this.state.cursor.blockIndex]
        if (block && isTextBlock(block)) {
          const text = blockToText(block)
          if (this.state.cursor.offset === 0 || text.trim() === '') {
            // Trigger slash command menu
            this.state.dispatch({ type: 'insert-text', text: '/' })
            if (this.onSlashTrigger) {
              const caretEl = this.canvas.querySelector('.ed-cursor') as HTMLElement
              if (caretEl) {
                const rect = caretEl.getBoundingClientRect()
                this.onSlashTrigger(rect.left, rect.bottom + 4)
              }
            }
            return
          }
        }
      }

      this.state.dispatch({ type: 'insert-text', text: e.data })
      this.textarea.value = ''
    }
  }

  private onCopy(e: ClipboardEvent): void {
    if (!this.state.selection) return
    e.preventDefault()
    const text = this.selection.getSelectedText(this.state.doc, this.state.selection)
    e.clipboardData?.setData('text/plain', text)
  }

  private onCut(e: ClipboardEvent): void {
    this.onCopy(e)
    if (this.state.selection) {
      this.state.dispatch({ type: 'delete-text', direction: 'backward' })
    }
  }

  private onPaste(e: ClipboardEvent): void {
    e.preventDefault()
    const text = e.clipboardData?.getData('text/plain')
    if (text) {
      this.state.dispatch({ type: 'insert-text', text })
    }
  }

  private onMouseDown(e: MouseEvent): void {
    if (e.target instanceof HTMLElement && e.target.closest('.ed-toolbar, .ed-slash-menu, .ed-outline')) return

    this.mouseDown = true
    const pos = this.cursor.hitTest(e.clientX, e.clientY)

    if (e.shiftKey) {
      this.state.selection = {
        anchor: this.state.cursor,
        focus: pos,
      }
    } else {
      this.state.cursor = pos
      this.state.selection = null
    }

    this.state.emit('cursor-change', { cursor: this.state.cursor, selection: this.state.selection })
    this.focus()
  }

  private onMouseMove(e: MouseEvent): void {
    if (!this.mouseDown) return

    const pos = this.cursor.hitTest(e.clientX, e.clientY)
    if (!this.state.selection) {
      this.state.selection = { anchor: this.state.cursor, focus: pos }
    } else {
      this.state.selection = { ...this.state.selection, focus: pos }
    }
    this.state.emit('cursor-change', { cursor: this.state.cursor, selection: this.state.selection })
  }

  private onMouseUp(_e: MouseEvent): void {
    this.mouseDown = false
  }

  private onDblClick(e: MouseEvent): void {
    const pos = this.cursor.hitTest(e.clientX, e.clientY)
    const sel = this.selection.selectWord(pos, this.state.doc)
    if (sel) {
      this.state.cursor = sel.anchor
      this.state.selection = sel
      this.state.emit('cursor-change', { cursor: this.state.cursor, selection: this.state.selection })
    }
  }

  private updateCursorWithShift(newPos: CursorPosition, shift: boolean): void {
    if (shift) {
      if (!this.state.selection) {
        this.state.selection = { anchor: this.state.cursor, focus: newPos }
      } else {
        this.state.selection = { ...this.state.selection, focus: newPos }
      }
    } else {
      this.state.selection = null
    }
    this.state.cursor = newPos
    this.state.emit('cursor-change', { cursor: this.state.cursor, selection: this.state.selection })
    this.cursor.restartBlink()
  }
}
