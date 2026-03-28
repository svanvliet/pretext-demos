/**
 * Editor State — central state manager with event bus and command dispatch.
 */
import type {
  BlockNode,
  CursorPosition,
  SelectionRange,
  ViewMode,
  EditorTheme,
  EditorCommand,
  EditorEventMap,
  EventHandler,
} from './types.ts'
import { inlineToText, isTextBlock, blockToText } from './types.ts'
import { parseMarkdown } from './parser.ts'
import { serializeMarkdown } from './serializer.ts'
import {
  insertText,
  deleteText,
  deleteRange,
  splitBlock,
  mergeBlockBackward,
  setBlockType,
  insertBlockAfter,
  createEmptyParagraph,
} from './model.ts'
import { History, type HistoryEntry } from './history.ts'

export class EditorState {
  doc: BlockNode[]
  cursor: CursorPosition
  selection: SelectionRange | null = null
  viewMode: ViewMode = 'wysiwyg'
  theme: EditorTheme = 'light'
  outlineOpen = true
  history: History

  private listeners = new Map<string, Set<Function>>()

  constructor(initialMarkdown: string) {
    this.doc = parseMarkdown(initialMarkdown)
    if (this.doc.length === 0) {
      this.doc = [createEmptyParagraph()]
    }
    this.cursor = { blockIndex: 0, offset: 0 }
    this.history = new History()
  }

  // ── Event bus ──

  on<K extends keyof EditorEventMap>(event: K, handler: EventHandler<K>): void {
    let set = this.listeners.get(event)
    if (!set) {
      set = new Set()
      this.listeners.set(event, set)
    }
    set.add(handler)
  }

  off<K extends keyof EditorEventMap>(event: K, handler: EventHandler<K>): void {
    this.listeners.get(event)?.delete(handler)
  }

  emit<K extends keyof EditorEventMap>(event: K, data: EditorEventMap[K]): void {
    const handlers = this.listeners.get(event)
    if (handlers) {
      for (const handler of handlers) {
        (handler as EventHandler<K>)(data)
      }
    }
  }

  // ── Command dispatch ──

  dispatch(command: EditorCommand): void {
    switch (command.type) {
      case 'insert-text':
        this.handleInsertText(command.text)
        break
      case 'delete-text':
        this.handleDeleteText(command.direction)
        break
      case 'split-block':
        this.handleSplitBlock()
        break
      case 'merge-block-backward':
        this.handleMergeBackward()
        break
      case 'set-block-type':
        this.handleSetBlockType(command.blockType, command.level)
        break
      case 'toggle-inline':
        // TODO: implement inline toggle
        break
      case 'insert-link':
        // TODO: implement link insertion
        break
      case 'insert-block':
        this.handleInsertBlock(command.block, command.afterIndex)
        break
      case 'undo':
        this.handleUndo()
        break
      case 'redo':
        this.handleRedo()
        break
      case 'set-view-mode':
        this.viewMode = command.mode
        this.emit('view-mode-change', { mode: command.mode })
        break
      case 'toggle-theme':
        this.theme = this.theme === 'light' ? 'dark' : 'light'
        this.emit('theme-change', { theme: this.theme })
        break
      case 'toggle-outline':
        this.outlineOpen = !this.outlineOpen
        this.emit('outline-toggle', { open: this.outlineOpen })
        break
      case 'select-all':
        this.handleSelectAll()
        break
    }
  }

  // ── Markdown get/set ──

  getMarkdown(): string {
    return serializeMarkdown(this.doc)
  }

  setMarkdown(md: string): void {
    this.pushHistory(true)
    this.doc = parseMarkdown(md)
    if (this.doc.length === 0) {
      this.doc = [createEmptyParagraph()]
    }
    this.cursor = { blockIndex: 0, offset: 0 }
    this.selection = null
    this.emit('doc-change', { doc: this.doc })
    this.emit('cursor-change', { cursor: this.cursor, selection: this.selection })
  }

  // ── Internal command handlers ──

  private pushHistory(forceNewGroup = false): void {
    this.history.push(
      {
        doc: this.doc,
        cursor: this.cursor,
        selection: this.selection,
        timestamp: Date.now(),
      },
      forceNewGroup
    )
  }

  private emitChanges(): void {
    this.emit('doc-change', { doc: this.doc })
    this.emit('cursor-change', { cursor: this.cursor, selection: this.selection })
  }

  private handleInsertText(text: string): void {
    this.pushHistory()

    if (this.selection) {
      const result = deleteRange(this.doc, this.selection)
      this.doc = result.doc
      this.cursor = result.cursor
      this.selection = null
    }

    const result = insertText(this.doc, this.cursor, text)
    this.doc = result.doc
    this.cursor = result.cursor
    this.emitChanges()
  }

  private handleDeleteText(direction: 'backward' | 'forward'): void {
    this.pushHistory()

    if (this.selection) {
      const result = deleteRange(this.doc, this.selection)
      this.doc = result.doc
      this.cursor = result.cursor
      this.selection = null
      this.emitChanges()
      return
    }

    const result = deleteText(this.doc, this.cursor, direction)
    this.doc = result.doc
    this.cursor = result.cursor
    this.emitChanges()
  }

  private handleSplitBlock(): void {
    this.pushHistory(true)

    if (this.selection) {
      const result = deleteRange(this.doc, this.selection)
      this.doc = result.doc
      this.cursor = result.cursor
      this.selection = null
    }

    const result = splitBlock(this.doc, this.cursor)
    this.doc = result.doc
    this.cursor = result.cursor
    this.emitChanges()
  }

  private handleMergeBackward(): void {
    this.pushHistory(true)
    const result = mergeBlockBackward(this.doc, this.cursor.blockIndex)
    this.doc = result.doc
    this.cursor = result.cursor
    this.selection = null
    this.emitChanges()
  }

  private handleSetBlockType(blockType: string, level?: number): void {
    this.pushHistory(true)
    this.doc = setBlockType(this.doc, this.cursor.blockIndex, blockType, level)
    this.emitChanges()
  }

  private handleInsertBlock(block: BlockNode, afterIndex: number): void {
    this.pushHistory(true)
    this.doc = insertBlockAfter(this.doc, afterIndex, block)
    this.cursor = { blockIndex: afterIndex + 1, offset: 0 }
    this.selection = null
    this.emitChanges()
  }

  private handleUndo(): void {
    const current: HistoryEntry = {
      doc: this.doc,
      cursor: this.cursor,
      selection: this.selection,
      timestamp: Date.now(),
    }
    const entry = this.history.undo(current)
    if (entry) {
      this.doc = entry.doc
      this.cursor = entry.cursor
      this.selection = entry.selection
      this.emitChanges()
    }
  }

  private handleRedo(): void {
    const current: HistoryEntry = {
      doc: this.doc,
      cursor: this.cursor,
      selection: this.selection,
      timestamp: Date.now(),
    }
    const entry = this.history.redo(current)
    if (entry) {
      this.doc = entry.doc
      this.cursor = entry.cursor
      this.selection = entry.selection
      this.emitChanges()
    }
  }

  private handleSelectAll(): void {
    const lastBlock = this.doc[this.doc.length - 1]!
    const lastLen = blockToText(lastBlock).length
    this.selection = {
      anchor: { blockIndex: 0, offset: 0 },
      focus: { blockIndex: this.doc.length - 1, offset: lastLen },
    }
    this.emit('cursor-change', { cursor: this.cursor, selection: this.selection })
  }
}
