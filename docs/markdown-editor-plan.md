# Markdown Editor — Implementation Plan

## Summary

A standalone WYSIWYG Markdown editor built entirely on Pretext's text measurement engine. No React, no ProseMirror, no contentEditable. Pure TypeScript + DOM with a hidden textarea for input capture, custom cursor/selection rendering, and Pretext-powered text layout.

**Key decisions:**
- **Rendering:** Full custom rendering (no contentEditable) — most Pretext-native approach
- **Markdown parsing:** `remark` + `remark-parse` — gives full mdast AST with position tracking (line/col/offset per node)
- **Editing:** Full editing from day 1 (cursor, selection, typing, formatting)
- **Theme:** Light + dark mode from the start (CSS custom properties)
- **View modes:** All three — WYSIWYG, Source, Split
- **Sample content:** Pre-loaded with the requirements doc itself

---

## Architecture

### Rendering Pipeline
```
Markdown string
    ↓ remark-parse
mdast AST (with source positions)
    ↓ transform
DocNode[] (our internal model)
    ↓ render (per block)
Pretext prepare/layout → line geometry
    ↓ DOM sync
Positioned <div> lines with <span> fragments
    ↑ user input (hidden textarea)
DocNode[] updated → re-render affected blocks
    ↓ serialize
Markdown string (for source view)
```

### Module Dependency Graph
```
types.ts ──────────────────────────────────────────────────────────
   │                                                               
   ├── parser.ts (remark → DocNode[])                              
   ├── serializer.ts (DocNode[] → markdown string)                 
   ├── model.ts (document operations: insert, delete, split, merge)
   ├── history.ts (undo/redo command stack)                        
   │      │                                                        
   └── state.ts (central state: doc, cursor, selection, viewMode)  
          │                                                        
          ├─── renderer.ts ◄── Pretext APIs                        
          │       │            (prepareWithSegments, layoutWithLines)
          │       │                                                 
          │    cursor.ts (caret positioning + movement)             
          │       │                                                 
          │    selection.ts (range highlighting)                    
          │       │                                                 
          │    input.ts (hidden textarea + keyboard + clipboard)    
          │                                                        
          ├─── toolbar.ts (formatting buttons)                     
          ├─── slash-commands.ts (floating menu)                   
          ├─── outline.ts (heading tree panel)                     
          ├─── source-view.ts (raw markdown pane)                  
          └─── status-bar.ts (word/char count)                     
                   │                                               
               editor.ts (shell: layout, view modes, wiring)       
                   │                                               
               index.ts + index.html (entry point)                 
```

---

## File Structure

```
demos/markdown-editor/
├── index.html                 # Entry point HTML + base layout
├── index.ts                   # Bootstrap, sample content, mount
├── styles.css                 # All editor CSS (light + dark themes)
├── core/
│   ├── types.ts               # Document model types, cursor, state types
│   ├── parser.ts              # Markdown → DocNode[] (via remark)
│   ├── serializer.ts          # DocNode[] → Markdown string
│   ├── model.ts               # Document mutations (insert/delete/split/merge)
│   ├── state.ts               # EditorState: doc, cursor, selection, history
│   └── history.ts             # Undo/redo stack with grouping
├── rendering/
│   ├── renderer.ts            # Block renderer: DocNode → DOM via Pretext
│   ├── cursor.ts              # Caret positioning, movement, blinking
│   ├── selection.ts           # Selection ranges + highlight overlays
│   └── input.ts               # Hidden textarea, keydown, IME, clipboard
├── ui/
│   ├── toolbar.ts             # Formatting toolbar + heading dropdown
│   ├── slash-commands.ts      # Floating command menu
│   ├── outline.ts             # Document outline panel
│   ├── source-view.ts         # Raw Markdown source pane
│   └── status-bar.ts          # Word/char count bar
└── editor.ts                  # Editor shell: layout, view modes, wiring
```

---

## Phase 0: Setup & Dependencies

### 0.1 — Install Dependencies
- `remark` + `remark-parse` for Markdown → mdast parsing
- `mdast-util-to-string` for extracting plain text from mdast nodes
- `unified` (remark's processor)
- Update `package.json` scripts to serve the editor at `/markdown-editor`

### 0.2 — Directory Structure
- Create `demos/markdown-editor/` with `core/`, `rendering/`, `ui/` subdirectories
- Verify imports resolve through Bun's bundler

---

## Phase 1: Foundation (Sequential — Critical Path)

Everything in this phase must be built before any UI or rendering work can begin. These modules define the data model, parsing, and state management that every other module depends on.

### 1.1 — `core/types.ts` — Type Definitions

The single source of truth for all types. Every module imports from here.

```typescript
// === Document Model ===
type BlockNode =
  | HeadingNode | ParagraphNode | BlockquoteNode
  | BulletListNode | OrderedListNode | CodeBlockNode
  | HorizontalRuleNode | ImageNode

type HeadingNode = { type: 'heading'; level: 1|2|3|4|5|6; children: InlineNode[]; id: string }
type ParagraphNode = { type: 'paragraph'; children: InlineNode[]; id: string }
type BlockquoteNode = { type: 'blockquote'; children: BlockNode[]; id: string }
type BulletListNode = { type: 'bullet-list'; items: ListItemNode[]; id: string }
type OrderedListNode = { type: 'ordered-list'; start: number; items: ListItemNode[]; id: string }
type CodeBlockNode = { type: 'code-block'; language: string; content: string; id: string }
type HorizontalRuleNode = { type: 'horizontal-rule'; id: string }
type ImageNode = { type: 'image'; src: string; alt: string; title?: string; id: string }
type ListItemNode = { children: BlockNode[] }

type InlineNode =
  | TextNode | BoldNode | ItalicNode | CodeInlineNode
  | LinkNode | StrikethroughNode | LineBreakNode

type TextNode = { type: 'text'; text: string }
type BoldNode = { type: 'bold'; children: InlineNode[] }
type ItalicNode = { type: 'italic'; children: InlineNode[] }
type CodeInlineNode = { type: 'code'; text: string }
type LinkNode = { type: 'link'; href: string; children: InlineNode[] }
type StrikethroughNode = { type: 'strikethrough'; children: InlineNode[] }
type LineBreakNode = { type: 'line-break' }

// === Cursor & Selection ===
type CursorPosition = { blockIndex: number; offset: number }
type SelectionRange = { anchor: CursorPosition; focus: CursorPosition }

// === Editor State ===
type ViewMode = 'wysiwyg' | 'source' | 'split'
type EditorTheme = 'light' | 'dark'

type EditorState = {
  doc: BlockNode[]
  cursor: CursorPosition
  selection: SelectionRange | null
  viewMode: ViewMode
  theme: EditorTheme
  outlineOpen: boolean
}

// === Editor Commands (for undo/redo + toolbar) ===
type EditorCommand =
  | { type: 'insert-text'; text: string }
  | { type: 'delete-text'; direction: 'backward' | 'forward' }
  | { type: 'split-block' }
  | { type: 'merge-block-backward' }
  | { type: 'set-block-type'; blockType: BlockNode['type']; level?: number }
  | { type: 'toggle-inline'; format: 'bold' | 'italic' | 'strikethrough' | 'code' }
  | { type: 'insert-link'; href: string }
  | { type: 'insert-block'; block: BlockNode }
  | { type: 'indent-list' }
  | { type: 'outdent-list' }
  | { type: 'move-cursor'; direction: 'up'|'down'|'left'|'right'; shift?: boolean; word?: boolean }
  | { type: 'select-all' }
  | { type: 'undo' }
  | { type: 'redo' }

// === Event Bus ===
type EditorEventMap = {
  'doc-change': { doc: BlockNode[] }
  'cursor-change': { cursor: CursorPosition; selection: SelectionRange | null }
  'view-mode-change': { mode: ViewMode }
  'theme-change': { theme: EditorTheme }
  'command': EditorCommand
}
```

**Key design:** Every block node has a unique `id` (generated via `crypto.randomUUID()` or counter) for efficient DOM diffing and cursor tracking.

### 1.2 — `styles.css` — Complete Editor Styles

All CSS for the editor, organized into sections. Uses CSS custom properties for light/dark theming.

```
Sections:
1. Theme tokens (--editor-bg, --editor-text, --editor-accent, etc.)
2. Layout (shell, panels, toolbar, editor canvas, status bar)
3. Toolbar styles (buttons, heading dropdown, groups, separators)
4. Editor canvas (blocks, lines, inline formatting spans)
5. Cursor + selection overlays
6. Slash command menu (floating, filtered items, keyboard highlight)
7. Outline panel (heading tree, active state, collapse/expand)
8. Source view (textarea, line numbers)
9. Status bar
10. Dark theme overrides ([data-theme="dark"] selectors)
11. Responsive adjustments
```

**Theme approach:** `[data-theme="dark"]` on root element overrides all custom properties. Toggle via button in toolbar/header.

### 1.3 — `core/parser.ts` — Markdown → DocNode[]

Uses `remark-parse` to produce mdast, then transforms to our DocNode[] model.

```typescript
export function parseMarkdown(markdown: string): BlockNode[]
// Internally:
// 1. unified().use(remarkParse).parse(markdown) → mdast root
// 2. Walk mdast nodes, transform to our BlockNode types
// 3. Generate unique IDs for each block
// 4. Handle nested structures (blockquotes, lists)
```

**mdast → DocNode mapping:**
- `mdast.heading` → `HeadingNode` (depth → level)
- `mdast.paragraph` → `ParagraphNode`
- `mdast.blockquote` → `BlockquoteNode` (recursive)
- `mdast.list` (ordered: false) → `BulletListNode`
- `mdast.list` (ordered: true) → `OrderedListNode`
- `mdast.code` → `CodeBlockNode`
- `mdast.thematicBreak` → `HorizontalRuleNode`
- `mdast.image` → `ImageNode`
- Inline: `strong` → `BoldNode`, `emphasis` → `ItalicNode`, `inlineCode` → `CodeInlineNode`, `link` → `LinkNode`, `delete` → `StrikethroughNode`

### 1.4 — `core/serializer.ts` — DocNode[] → Markdown String

Walks the document tree and produces clean Markdown output.

```typescript
export function serializeMarkdown(doc: BlockNode[]): string
// Handles:
// - Heading levels (# through ######)
// - Nested blockquotes (> prefixing)
// - List indentation (2-space nesting)
// - Inline formatting (**bold**, *italic*, `code`, [link](url), ~~strike~~)
// - Code block fencing (```)
// - Horizontal rules (---)
// - Image syntax (![alt](src "title"))
```

### 1.5 — `core/model.ts` — Document Operations

Pure functions that operate on the document model. These are the building blocks for all editing operations.

```typescript
// Block operations
export function insertBlockAfter(doc: BlockNode[], afterIndex: number, block: BlockNode): BlockNode[]
export function removeBlock(doc: BlockNode[], index: number): BlockNode[]
export function replaceBlock(doc: BlockNode[], index: number, block: BlockNode): BlockNode[]
export function splitBlock(doc: BlockNode[], position: CursorPosition): { doc: BlockNode[]; cursor: CursorPosition }
export function mergeBlockBackward(doc: BlockNode[], blockIndex: number): { doc: BlockNode[]; cursor: CursorPosition }

// Inline operations
export function insertText(doc: BlockNode[], position: CursorPosition, text: string): { doc: BlockNode[]; cursor: CursorPosition }
export function deleteText(doc: BlockNode[], position: CursorPosition, direction: 'backward' | 'forward'): { doc: BlockNode[]; cursor: CursorPosition }
export function deleteRange(doc: BlockNode[], range: SelectionRange): { doc: BlockNode[]; cursor: CursorPosition }
export function toggleInlineFormat(doc: BlockNode[], range: SelectionRange, format: 'bold'|'italic'|'strikethrough'|'code'): BlockNode[]
export function insertLink(doc: BlockNode[], range: SelectionRange, href: string): BlockNode[]

// Block type conversion
export function setBlockType(doc: BlockNode[], blockIndex: number, type: BlockNode['type'], level?: number): BlockNode[]

// Helpers
export function getPlainText(node: BlockNode): string
export function getBlockAtIndex(doc: BlockNode[], index: number): BlockNode | null
export function getInlineNodesText(nodes: InlineNode[]): string
export function flattenInlineToText(nodes: InlineNode[]): string
```

### 1.6 — `core/history.ts` — Undo/Redo Stack

Command-pattern history with grouping (typing a word = one undo step).

```typescript
type HistoryEntry = {
  doc: BlockNode[]
  cursor: CursorPosition
  selection: SelectionRange | null
  timestamp: number
}

export class History {
  private undoStack: HistoryEntry[]
  private redoStack: HistoryEntry[]
  private groupTimeout: number  // ms — changes within this window merge

  push(entry: HistoryEntry): void
  undo(): HistoryEntry | null
  redo(): HistoryEntry | null
  canUndo(): boolean
  canRedo(): boolean
}
```

**Grouping:** Changes within 500ms of each other are merged into a single undo step. Structural changes (Enter, block type change) always create a new group.

### 1.7 — `core/state.ts` — Central Editor State

The central state manager. Holds the document, cursor, selection, and emits events.

```typescript
export class EditorState {
  doc: BlockNode[]
  cursor: CursorPosition
  selection: SelectionRange | null
  viewMode: ViewMode
  theme: EditorTheme
  outlineOpen: boolean
  history: History

  // Event bus
  on<K extends keyof EditorEventMap>(event: K, handler: (data: EditorEventMap[K]) => void): void
  emit<K extends keyof EditorEventMap>(event: K, data: EditorEventMap[K]): void

  // Command dispatch
  dispatch(command: EditorCommand): void
  // Routes commands to model operations, updates state, emits events

  // Derived
  getMarkdown(): string  // serialize current doc
  setMarkdown(md: string): void  // parse and replace doc
}
```

---

## Phase 2: Rendering + Editing Core (Sequential — Most Complex)

This phase builds the custom rendering engine and input system. These modules are tightly coupled and must be built together.

### 2.1 — `rendering/renderer.ts` — Block Renderer

The heart of the editor. Renders DocNode[] to DOM using Pretext for text measurement.

**Architecture:**
- Each block type has a dedicated render function
- Text blocks (heading, paragraph) use Pretext `prepareWithSegments` + `layoutWithLines`
- Lines are absolutely positioned `<div>` elements
- Inline formatting produces `<span>` elements within lines
- DOM is efficiently updated via a block-level diff (compare block IDs, only re-render changed blocks)

```typescript
export class BlockRenderer {
  private container: HTMLElement
  private blockElements: Map<string, HTMLElement>  // blockId → DOM element
  private preparedCache: Map<string, PreparedTextWithSegments>  // blockId+font → prepared

  render(doc: BlockNode[], editorWidth: number): void
  // For each block:
  //   1. Check if block has changed (by ID + content hash)
  //   2. If changed: re-prepare with Pretext, re-layout, rebuild DOM
  //   3. If unchanged: skip (DOM already correct)

  getBlockElement(blockId: string): HTMLElement | null
  getLineGeometry(blockId: string): LineGeometry[]
  // Returns: { y, height, width, fragments: { x, width, text, style }[] }[]
  // Used by cursor.ts and selection.ts for positioning

  getBlockYOffset(blockIndex: number): number
  // Cumulative height of blocks above this index
}

// Block-specific renderers
function renderHeading(node: HeadingNode, width: number): RenderedBlock
function renderParagraph(node: ParagraphNode, width: number): RenderedBlock
function renderCodeBlock(node: CodeBlockNode, width: number): RenderedBlock
function renderBlockquote(node: BlockquoteNode, width: number): RenderedBlock
function renderList(node: BulletListNode | OrderedListNode, width: number): RenderedBlock
function renderHorizontalRule(): RenderedBlock
function renderImage(node: ImageNode, width: number): RenderedBlock
```

**Inline rendering approach:**
- Flatten InlineNode[] to a styled text run: `[{ text: "hello ", style: 'normal' }, { text: "world", style: 'bold' }]`
- Concatenate all text, `prepareWithSegments` the full string
- `layoutWithLines` to get line breaks
- For each line, map character ranges back to the styled runs to create `<span>` fragments
- Each span gets appropriate CSS class (`ed-bold`, `ed-italic`, `ed-code`, `ed-link`)

**Pretext integration:**
```typescript
// Per text block:
const plainText = flattenInlineToText(node.children)
const prepared = prepareWithSegments(plainText, fontForBlock(node))
const { lines } = layoutWithLines(prepared, editorWidth, lineHeightForBlock(node))

// lines[i].text gives us the text for line i
// We map those character ranges back to InlineNode styles
```

### 2.2 — `rendering/cursor.ts` — Caret System

Custom cursor rendered as an absolutely positioned thin div.

```typescript
export class CursorManager {
  private caretElement: HTMLDivElement
  private blinkInterval: number

  // Position the caret based on document cursor
  updatePosition(state: EditorState, renderer: BlockRenderer): void
  // 1. Find the block at cursor.blockIndex
  // 2. Get line geometry from renderer
  // 3. Find which line + fragment contains cursor.offset
  // 4. Calculate pixel X from character offset within fragment
  // 5. Position caretElement at (x, lineY)

  // Cursor movement
  moveLeft(state: EditorState): CursorPosition
  moveRight(state: EditorState): CursorPosition
  moveUp(state: EditorState, renderer: BlockRenderer): CursorPosition
  moveDown(state: EditorState, renderer: BlockRenderer): CursorPosition
  moveWordLeft(state: EditorState): CursorPosition
  moveWordRight(state: EditorState): CursorPosition
  moveToLineStart(state: EditorState, renderer: BlockRenderer): CursorPosition
  moveToLineEnd(state: EditorState, renderer: BlockRenderer): CursorPosition

  // Hit testing (click → cursor position)
  hitTest(x: number, y: number, renderer: BlockRenderer): CursorPosition
  // 1. Find which block's Y range contains the click
  // 2. Find which line within that block
  // 3. Binary search fragments for closest character boundary

  show(): void
  hide(): void
  restartBlink(): void
}
```

### 2.3 — `rendering/selection.ts` — Selection System

Renders selection highlights as positioned overlay divs.

```typescript
export class SelectionManager {
  private highlightContainer: HTMLDivElement
  private highlightElements: HTMLDivElement[]

  // Render selection highlights
  updateHighlights(range: SelectionRange, renderer: BlockRenderer): void
  // For each line in the selection range:
  //   Create a highlight div at (lineX, lineY, selectionWidth, lineHeight)
  // Multi-line: first line from cursor to end, middle lines full width, last line from start to cursor

  // Extend selection via shift+click or shift+arrow
  extendSelection(anchor: CursorPosition, focus: CursorPosition): SelectionRange

  // Get selected text
  getSelectedText(doc: BlockNode[], range: SelectionRange): string

  // Double-click word selection
  selectWord(position: CursorPosition, doc: BlockNode[]): SelectionRange

  // Triple-click paragraph selection
  selectBlock(blockIndex: number, doc: BlockNode[]): SelectionRange

  clear(): void
}
```

### 2.4 — `rendering/input.ts` — Input Handler

Hidden textarea that captures all keyboard input, including IME composition.

```typescript
export class InputHandler {
  private textarea: HTMLTextAreaElement  // Hidden, positioned at cursor
  private composing: boolean  // IME composition state

  constructor(state: EditorState, cursor: CursorManager, selection: SelectionManager, renderer: BlockRenderer)

  // Keyboard handling
  private onKeyDown(e: KeyboardEvent): void
  // Routes to:
  //   Enter → split block / continue list
  //   Backspace → delete backward / merge block
  //   Delete → delete forward
  //   Tab → indent list / insert tab in code block
  //   Arrow keys → cursor movement (with shift for selection)
  //   Cmd+B/I/E/K → inline formatting
  //   Cmd+Z / Cmd+Shift+Z → undo/redo
  //   Cmd+Shift+M → cycle view mode
  //   / at line start → open slash commands
  //   Escape → close menus, clear selection

  private onInput(e: InputEvent): void
  // Character input: insert at cursor, replace selection

  private onCompositionStart/Update/End(): void
  // IME handling for CJK input

  // Clipboard
  private onCopy(e: ClipboardEvent): void
  private onCut(e: ClipboardEvent): void
  private onPaste(e: ClipboardEvent): void
  // Paste: detect if clipboard contains Markdown, parse if so

  // Mouse
  private onClick(e: MouseEvent): void     // position cursor via hit test
  private onMouseDown(e: MouseEvent): void  // start selection
  private onMouseMove(e: MouseEvent): void  // extend selection
  private onMouseUp(e: MouseEvent): void    // end selection
  private onDblClick(e: MouseEvent): void   // select word
  private onTripleClick(e: MouseEvent): void // select block

  focus(): void
  blur(): void
}
```

---

## Phase 3: UI Components (Parallelizable)

These components are independent and can be built by separate agents once Phase 1 types are available. Each component:
- Receives an `EditorState` reference
- Listens for events
- Dispatches commands

### 3.1 — `ui/toolbar.ts` — Formatting Toolbar

**Visual reference:** See notebook-md-layout.png — horizontal bar with heading dropdown + icon buttons grouped by function.

```typescript
export class Toolbar {
  element: HTMLElement

  constructor(state: EditorState)

  // Groups:
  // [Heading ▾] [B] [I] [U] [S] [<>] [✎] | [•] [1.] [❝] | [—] [🖼] | [↶] [↷] | [☀/🌙] [⊞]

  // Updates:
  // - Heading dropdown reflects current block type
  // - Bold/Italic/etc buttons show active state when cursor is inside formatted text
  // - Undo/Redo buttons disabled when stack is empty
  // - Disabled entirely in Source-only mode
}
```

**Button groups (matching Notebook.md layout):**
1. **Block type:** Heading dropdown (Paragraph, H1-H6)
2. **Inline:** Bold, Italic, Underline, Strikethrough, Code, Highlight
3. **Lists:** Bullet List, Ordered List, Toggle List
4. **Insert:** Blockquote, Callout, Horizontal Rule, Table, Link, Image
5. **History:** Undo, Redo
6. **View:** Markdown/Source toggle, Split view toggle

### 3.2 — `ui/slash-commands.ts` — Floating Command Menu

**Visual reference:** See slash-command-menu.png — floating panel with icon + title + description per item.

```typescript
type SlashCommandItem = {
  icon: string        // Text icon (¶, H1, H2, etc.) or emoji
  title: string       // "Heading 1"
  description: string // "Large heading"
  action: EditorCommand
}

export class SlashCommandMenu {
  element: HTMLElement
  private items: SlashCommandItem[]
  private filteredItems: SlashCommandItem[]
  private selectedIndex: number
  private visible: boolean

  constructor(state: EditorState)

  show(x: number, y: number): void
  hide(): void
  filter(query: string): void     // Update filtered list as user types after /
  moveSelection(delta: number): void  // ↑/↓ arrow keys
  executeSelected(): void          // Enter key
  isVisible(): boolean
}
```

**Menu items (from requirements + screenshot):**
| Icon | Title | Description |
|------|-------|-------------|
| ¶ | Paragraph | Plain text block |
| H1 | Heading 1 | Large heading |
| H2 | Heading 2 | Medium heading |
| H3 | Heading 3 | Small heading |
| • | Bullet List | Unordered list |
| 1. | Numbered List | Ordered list |
| ❝ | Blockquote | Indented quote |
| {} | Code Block | Fenced code |
| — | Horizontal Rule | Divider line |
| 🖼 | Image | Insert image |

### 3.3 — `ui/outline.ts` — Document Outline Panel

**Visual reference:** See notebook-md-layout.png — left panel with indented heading tree.

```typescript
type OutlineItem = {
  text: string
  level: number
  blockIndex: number
  blockId: string
}

export class OutlinePanel {
  element: HTMLElement
  private items: OutlineItem[]
  private collapsed: boolean

  constructor(state: EditorState)

  // Extract headings from doc
  update(doc: BlockNode[]): void

  // Click heading → scroll editor to that block
  scrollToBlock(blockIndex: number): void

  // Highlight active heading based on scroll position
  setActiveHeading(blockIndex: number): void

  // Collapse/expand
  toggle(): void

  // Resize via drag handle (CSS resize or custom drag)
}
```

### 3.4 — `ui/source-view.ts` — Raw Markdown Pane

```typescript
export class SourceView {
  element: HTMLElement
  private textarea: HTMLTextAreaElement
  private lineNumbers: HTMLElement
  private syncTimeout: number | null

  constructor(state: EditorState)

  // Update content from doc
  setContent(markdown: string): void

  // User edits in source → parse + update doc (debounced 500ms)
  private onInput(): void

  // Line numbers
  private updateLineNumbers(): void

  // Scroll sync with WYSIWYG (loose)
  syncScroll(editorScrollTop: number, editorScrollHeight: number): void
}
```

### 3.5 — `ui/status-bar.ts` — Word/Char Count

```typescript
export class StatusBar {
  element: HTMLElement
  private wordCountEl: HTMLSpanElement
  private charCountEl: HTMLSpanElement

  constructor(state: EditorState)

  update(doc: BlockNode[]): void
  // Walk all blocks, sum plain text lengths
  // Word count: split on whitespace
  // Debounced (100ms)
}
```

---

## Phase 4: Integration (Sequential)

### 4.1 — `editor.ts` — Editor Shell

The top-level component that wires everything together and manages the layout.

```typescript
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
  private shell: HTMLElement        // Root element
  private editorCanvas: HTMLElement // Scrollable WYSIWYG area
  private splitContainer: HTMLElement

  constructor(container: HTMLElement, initialMarkdown: string)

  // View mode switching
  setViewMode(mode: ViewMode): void
  cycleViewMode(): void

  // Theme
  setTheme(theme: EditorTheme): void
  toggleTheme(): void

  // Resize handling
  private onResize(): void
  // Recalculate editor width → re-render all blocks

  // Split view sync
  private syncWysiwygToSource(): void
  private syncSourceToWysiwyg(): void  // Debounced 500ms

  // Public API
  getMarkdown(): string
  setMarkdown(md: string): void
  focus(): void
  destroy(): void
}
```

### 4.2 — `index.html` + `index.ts` — Entry Point

HTML page with minimal structure (editor shell container + link to styles).
TypeScript mounts the editor with the requirements doc as sample content.

```typescript
import { Editor } from './editor.ts'

// Load sample markdown (the requirements doc itself)
const sampleMarkdown = `# Pretext Markdown Editor — Requirements\n\n...`

const editor = new Editor(
  document.getElementById('editor-root')!,
  sampleMarkdown
)
```

---

## Parallelization Strategy

### What must be sequential (one agent):
```
Phase 0 (setup)
    → Phase 1 (foundation: types, parser, serializer, model, history, state, styles)
        → Phase 2 (renderer, cursor, selection, input — tightly coupled)
            → Phase 4 (editor shell, entry point)
```

### What can be parallel (background agents):
Once Phase 1 is complete, Phase 3 components can ALL run in parallel:
```
Phase 1 complete
    ├── Agent A: ui/toolbar.ts
    ├── Agent B: ui/slash-commands.ts
    ├── Agent C: ui/outline.ts
    ├── Agent D: ui/source-view.ts
    └── Agent E: ui/status-bar.ts
```

These agents only need the type definitions from Phase 1 and the EditorState API. They emit commands and listen for events — they don't need the renderer.

**Phase 2 runs concurrently with Phase 3** — the rendering/editing core is built by the main agent while UI components are built by background agents.

### Agent Reporting

Each background agent should:
1. Read `core/types.ts` and `core/state.ts` to understand the API
2. Create its module file
3. Verify TypeScript compiles
4. Report completion

---

## Execution Order

```
Step 1: Phase 0 — Setup (install remark, create directories)
Step 2: Phase 1 — Foundation (types, styles, parser, serializer, model, history, state)
Step 3: Launch Phase 3 agents (toolbar, slash-commands, outline, source-view, status-bar)
Step 4: Phase 2 — Build renderer, cursor, selection, input (while Phase 3 agents run)
Step 5: Collect Phase 3 results
Step 6: Phase 4 — Wire everything together in editor.ts + index.ts/html
Step 7: Test end-to-end, fix integration issues
```

---

## Fonts & Sizing

| Element | Font | Size | Line Height |
|---------|------|------|-------------|
| H1 | System sans-serif | 32px | 40px |
| H2 | System sans-serif | 26px | 34px |
| H3 | System sans-serif | 22px | 30px |
| H4-H6 | System sans-serif | 18-16px | 26-24px |
| Paragraph | System sans-serif | 16px | 24px |
| Code block | System monospace | 14px | 22px |
| Inline code | System monospace | 14px | inherit |
| Toolbar | System sans-serif | 13px | — |
| Outline | System sans-serif | 13px | 20px |
| Status bar | System monospace | 12px | — |

---

## Testing Strategy

Tests are written alongside each module to validate early and often. Run with `bun test`.

| Module | Test File | What's Tested |
|--------|-----------|---------------|
| `core/parser.ts` | `tests/editor/parser.test.ts` | Markdown → DocNode[] for all block/inline types, edge cases |
| `core/serializer.ts` | `tests/editor/serializer.test.ts` | DocNode[] → Markdown round-trip fidelity |
| `core/model.ts` | `tests/editor/model.test.ts` | insert/delete/split/merge ops, inline formatting toggles |
| `core/history.ts` | `tests/editor/history.test.ts` | Undo/redo push/pop, grouping within timeout |
| `core/state.ts` | `tests/editor/state.test.ts` | Command dispatch, event emission, markdown get/set |
| Round-trip | `tests/editor/roundtrip.test.ts` | parse → serialize → parse produces identical AST |

Tests for rendering/UI modules are skipped (DOM-dependent, visual verification). Core logic is fully tested.

---

## Risk Assessment

| Risk | Severity | Mitigation |
|------|----------|------------|
| Custom cursor positioning accuracy | High | Use Pretext's `walkLineRanges` for precise character-to-pixel mapping; test thoroughly with mixed inline styles |
| IME (CJK) input handling | Medium | Test composition events carefully; keep hidden textarea focused |
| Split view sync performance | Medium | Debounce source→WYSIWYG at 500ms; use block-level diffing for WYSIWYG→source |
| Large document performance | Medium | Block-level caching (only re-render changed blocks); consider virtualization if >500 blocks |
| Markdown round-tripping fidelity | Medium | Use remark for both parse and serialize to maintain consistency; test with the requirements doc |
| Nested structure editing (lists in blockquotes) | High | Start with flat block editing; add nesting support incrementally |
