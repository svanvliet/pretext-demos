/**
 * Markdown Editor — Type Definitions
 *
 * Single source of truth for all types used across the editor.
 */

// ── Unique ID generation ──

let _nextId = 0
export function generateId(): string {
  return `b${++_nextId}`
}

// ── Document Model (Block Nodes) ──

export type BlockNode =
  | HeadingNode
  | ParagraphNode
  | BlockquoteNode
  | BulletListNode
  | OrderedListNode
  | CodeBlockNode
  | HorizontalRuleNode
  | ImageNode

export type HeadingNode = {
  type: 'heading'
  level: 1 | 2 | 3 | 4 | 5 | 6
  children: InlineNode[]
  id: string
}

export type ParagraphNode = {
  type: 'paragraph'
  children: InlineNode[]
  id: string
}

export type BlockquoteNode = {
  type: 'blockquote'
  children: BlockNode[]
  id: string
}

export type BulletListNode = {
  type: 'bullet-list'
  items: ListItemNode[]
  id: string
}

export type OrderedListNode = {
  type: 'ordered-list'
  start: number
  items: ListItemNode[]
  id: string
}

export type CodeBlockNode = {
  type: 'code-block'
  language: string
  content: string
  id: string
}

export type HorizontalRuleNode = {
  type: 'horizontal-rule'
  id: string
}

export type ImageNode = {
  type: 'image'
  src: string
  alt: string
  title?: string
  id: string
}

export type ListItemNode = {
  children: BlockNode[]
}

// ── Inline Nodes ──

export type InlineNode =
  | TextNode
  | BoldNode
  | ItalicNode
  | CodeInlineNode
  | LinkNode
  | StrikethroughNode
  | LineBreakNode

export type TextNode = { type: 'text'; text: string }
export type BoldNode = { type: 'bold'; children: InlineNode[] }
export type ItalicNode = { type: 'italic'; children: InlineNode[] }
export type CodeInlineNode = { type: 'code'; text: string }
export type LinkNode = { type: 'link'; href: string; children: InlineNode[] }
export type StrikethroughNode = { type: 'strikethrough'; children: InlineNode[] }
export type LineBreakNode = { type: 'line-break' }

// ── Text blocks: blocks that contain inline children ──

export type TextBlockNode = HeadingNode | ParagraphNode

export function isTextBlock(node: BlockNode): node is TextBlockNode {
  return node.type === 'heading' || node.type === 'paragraph'
}

// ── Cursor & Selection ──

export type CursorPosition = {
  blockIndex: number
  offset: number // character offset into the block's plain text
}

export type SelectionRange = {
  anchor: CursorPosition
  focus: CursorPosition
}

export function isCollapsed(sel: SelectionRange): boolean {
  return sel.anchor.blockIndex === sel.focus.blockIndex && sel.anchor.offset === sel.focus.offset
}

export function normalizeRange(range: SelectionRange): { start: CursorPosition; end: CursorPosition } {
  const { anchor, focus } = range
  if (
    anchor.blockIndex < focus.blockIndex ||
    (anchor.blockIndex === focus.blockIndex && anchor.offset <= focus.offset)
  ) {
    return { start: anchor, end: focus }
  }
  return { start: focus, end: anchor }
}

// ── Editor State ──

export type ViewMode = 'wysiwyg' | 'source' | 'split'
export type EditorTheme = 'light' | 'dark'

// ── Editor Commands ──

export type EditorCommand =
  | { type: 'insert-text'; text: string }
  | { type: 'delete-text'; direction: 'backward' | 'forward' }
  | { type: 'split-block' }
  | { type: 'merge-block-backward' }
  | { type: 'set-block-type'; blockType: string; level?: number }
  | { type: 'toggle-inline'; format: 'bold' | 'italic' | 'strikethrough' | 'code' }
  | { type: 'insert-link'; href: string }
  | { type: 'insert-block'; block: BlockNode; afterIndex: number }
  | { type: 'indent-list' }
  | { type: 'outdent-list' }
  | { type: 'move-cursor'; direction: 'up' | 'down' | 'left' | 'right'; shift?: boolean; word?: boolean }
  | { type: 'select-all' }
  | { type: 'undo' }
  | { type: 'redo' }
  | { type: 'set-view-mode'; mode: ViewMode }
  | { type: 'toggle-theme' }
  | { type: 'toggle-outline' }

// ── Event Bus ──

export type EditorEventMap = {
  'doc-change': { doc: BlockNode[] }
  'cursor-change': { cursor: CursorPosition; selection: SelectionRange | null }
  'view-mode-change': { mode: ViewMode }
  'theme-change': { theme: EditorTheme }
  'outline-toggle': { open: boolean }
}

export type EventHandler<K extends keyof EditorEventMap> = (data: EditorEventMap[K]) => void

// ── Inline helper: flatten InlineNode[] to plain text ──

export function inlineToText(nodes: InlineNode[]): string {
  let result = ''
  for (const node of nodes) {
    switch (node.type) {
      case 'text':
        result += node.text
        break
      case 'code':
        result += node.text
        break
      case 'bold':
      case 'italic':
      case 'strikethrough':
      case 'link':
        result += inlineToText(node.children)
        break
      case 'line-break':
        result += '\n'
        break
    }
  }
  return result
}

/** Get the plain text of any block node. */
export function blockToText(node: BlockNode): string {
  switch (node.type) {
    case 'heading':
    case 'paragraph':
      return inlineToText(node.children)
    case 'code-block':
      return node.content
    case 'blockquote':
      return node.children.map(blockToText).join('\n')
    case 'bullet-list':
    case 'ordered-list':
      return node.items.map(item => item.children.map(blockToText).join('\n')).join('\n')
    case 'horizontal-rule':
      return ''
    case 'image':
      return node.alt
  }
}
