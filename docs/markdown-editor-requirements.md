# Pretext Markdown Editor — Requirements

**Status:** Draft  
**Framework:** Pretext (`@chenglou/pretext`) — pure TypeScript, no React, no Tiptap  
**Starting point:** `pages/demos/editorial-engine` demo in the Pretext repo  
**Reference:** Notebook.md editor (feature subset)

---

## 1\. Overview

A standalone WYSIWYG Markdown editor built entirely on Pretext's text measurement and layout engine. No React, no Tiptap, no ProseMirror. Pure TypeScript + DOM, following the patterns established in the Pretext demos (HTML page + TypeScript entry point, Bun dev server).

The editor renders Markdown as rich visual content in a main editing canvas, with a collapsible document outline panel, a formatting toolbar, slash commands, and the ability to view/edit raw Markdown source alongside the visual output.

### 1.1 Goals

-   **Pretext-native** — use Pretext for all text measurement and layout (no `getBoundingClientRect` for text sizing)
    
-   **Zero framework** — vanilla TypeScript + DOM manipulation, no React/Vue/Svelte
    
-   **Markdown-first** — internal document model is Markdown; WYSIWYG is a rendering layer on top
    
-   **Faithful to Notebook.md** — same visual feel, toolbar layout, and interaction patterns
    
-   **Demo quality** — structured like other Pretext demos (HTML + TS, runs via `bun start`)
    

### 1.2 Non-Goals (V1)

-   Collaborative editing (real-time / Yjs)
    
-   File I/O (open/save to disk)
    
-   Cloud storage integration
    
-   AI content generation
    
-   Tables, math/LaTeX, callouts, task lists (V2)
    
-   Mobile-specific UI (FAB, touch gestures)
    
-   Print/PDF export
    
-   Plugin system
    

---

## 2\. Architecture

### 2.1 Project Structure

```
pretext-demos/
  docs/
    markdown-editor-requirements.md   # This document
  pages/
    markdown-editor.html              # Entry point HTML
    markdown-editor.ts                # Main TypeScript entry
    markdown-editor/
      model.ts                        # Document model (Markdown AST)
      renderer.ts                     # Pretext-based WYSIWYG renderer
      cursor.ts                       # Cursor positioning and movement
      selection.ts                    # Text selection handling
      input.ts                        # Keyboard and clipboard input
      history.ts                      # Undo/redo stack
      toolbar.ts                      # Toolbar DOM construction + handlers
      slash-commands.ts               # Slash command menu + execution
      outline.ts                      # Document outline panel
      source-view.ts                  # Raw Markdown source pane
      markdown-parser.ts              # Markdown string → document model
      markdown-serializer.ts          # Document model → Markdown string
      styles.css                      # All editor styles
```

### 2.2 Document Model

The internal document model is a tree of typed nodes, parsed from Markdown and serializable back to Markdown. This is the single source of truth.

```typescript
type DocNode =
  | { type: 'heading'; level: 1 | 2 | 3 | 4 | 5 | 6; children: InlineNode[] }
  | { type: 'paragraph'; children: InlineNode[] }
  | { type: 'blockquote'; children: DocNode[] }
  | { type: 'bullet-list'; items: ListItem[] }
  | { type: 'ordered-list'; start: number; items: ListItem[] }
  | { type: 'code-block'; language: string; content: string }
  | { type: 'horizontal-rule' }
  | { type: 'image'; src: string; alt: string; title?: string }

type ListItem = { children: DocNode[] }

type InlineNode =
  | { type: 'text'; text: string }
  | { type: 'bold'; children: InlineNode[] }
  | { type: 'italic'; children: InlineNode[] }
  | { type: 'code'; text: string }
  | { type: 'link'; href: string; children: InlineNode[] }
  | { type: 'strikethrough'; children: InlineNode[] }
  | { type: 'line-break' }
```

### 2.3 Rendering Pipeline

```
Markdown string
    ↓ parse
Document model (AST)
    ↓ render
DOM nodes (using Pretext for text measurement/layout)
    ↓ user edits (keydown, input, paste)
Document model updated
    ↓ re-render (diffed)
DOM patched
    ↓ serialize
Markdown string (for source view sync)
```

Pretext's `prepareWithSegments` + `layoutWithLines` handles text measurement for each block. The renderer creates DOM elements but uses Pretext to calculate heights, line breaks, and cursor positions without relying on DOM layout reflow.

---

## 3\. Editor Canvas

### 3.1 Layout

```
┌─────────────────────────────────────────────────────────┐
│ Toolbar                                                 │
├────────────┬─────────────────────────────┬──────────────┤
│ Outline    │ Editor Canvas (main area)   │              │
│ Panel      │                             │  (split:     │
│            │ WYSIWYG editing surface     │   source     │
│ H1 Title   │                             │   pane)      │
│   H2 Sub   │                             │              │
│   H2 Sub   │                             │              │
│ H1 Other   │                             │              │
├────────────┴─────────────────────────────┴──────────────┤
│ Status Bar (word count, char count)                     │
└─────────────────────────────────────────────────────────┘
```

-   **Toolbar**: Fixed top bar with formatting buttons
    
-   **Outline panel**: Collapsible left panel listing document headings
    
-   **Editor canvas**: Main content area, scrollable, WYSIWYG rendering
    
-   **Source pane**: Shown in source or split mode, raw Markdown textarea
    
-   **Status bar**: Word count and character count
    

### 3.2 View Modes

Cycle with **Cmd+Shift+M** / **Ctrl+Shift+M**:

| Mode | Description |
| --- | --- |
| **WYSIWYG** | Visual editor only (default) |
| **Source** | Raw Markdown textarea only, with optional line numbers |
| **Split** | WYSIWYG left + Source right, synchronized content (500ms debounce) |

### 3.3 Theme

-   Light and dark mode support
    
-   Clean, minimal aesthetic matching Notebook.md
    
-   Monospace font for source view and code blocks
    
-   Proportional font (Inter or system-ui) for WYSIWYG content
    

---

## 4\. Block Types

### 4.1 Headings (H1–H6)

-   Rendered with distinct font sizes (H1 largest → H6 smallest)
    
-   Generated from `#` through `######` Markdown syntax
    
-   Toolbar: heading level dropdown selector
    
-   Slash commands: `/Heading 1`, `/Heading 2`, `/Heading 3`
    
-   Extracted into the outline panel
    

### 4.2 Paragraph

-   Default block type for plain text
    
-   Supports inline formatting (bold, italic, code, links, strikethrough)
    
-   Line wrapping handled by Pretext
    

### 4.3 Blockquote

-   Rendered with left border + indented text
    
-   Markdown: `> text`
    
-   Supports nested content (paragraphs, lists, other blockquotes)
    
-   Toolbar button + slash command: `/Blockquote`
    

### 4.4 Bullet List

-   Unordered list with `-` or `*` prefix
    
-   Supports nesting (indent with Tab, outdent with Shift+Tab)
    
-   Toolbar button + slash command: `/Bullet List`
    

### 4.5 Ordered List

-   Numbered list with `1.` prefix
    
-   Auto-incrementing numbers on display
    
-   Supports nesting
    
-   Toolbar button + slash command: `/Numbered List`
    

### 4.6 Code Block

-   Fenced with triple backticks (\`\`\`)
    
-   Optional language identifier for syntax highlighting
    
-   Rendered in monospace font with background
    
-   No WYSIWYG inline editing — treated as a raw text block
    
-   Slash command: `/Code Block`
    

### 4.7 Horizontal Rule

-   Rendered as a thin line divider
    
-   Markdown: `---` or `***`
    
-   Slash command: `/Horizontal Rule`
    

### 4.8 Image

-   Rendered inline with alt text
    
-   Markdown: `![alt](src "title")`
    
-   Slash command: `/Image` (prompts for URL and alt text)
    

---

## 5\. Inline Formatting

| Format | Markdown | Shortcut | Toolbar |
| --- | --- | --- | --- |
| **Bold** | `**text**` | Cmd+B | ✅ |
| **Italic** | `*text*` | Cmd+I | ✅ |
| **Strikethrough** | `~~text~~` | — | ✅ |
| **Inline Code** | `` `text` `` | Cmd+E | ✅ |
| **Link** | `[text](url)` | Cmd+K | ✅ |

---

## 6\. Toolbar

Fixed horizontal bar at the top of the editor. Buttons grouped logically:

```
[ Heading ▾ ] [ B ] [ I ] [ S ] [ <> ] [ 🔗 ] | [ • ] [ 1. ] [ ❝ ] | [ {} ] [ ― ] [ 🖼 ] | [ ↶ ] [ ↷ ]
```

| Group | Buttons |
| --- | --- |
| **Text** | Heading selector (dropdown: P, H1–H6), Bold, Italic, Strikethrough, Inline Code, Link |
| **Blocks** | Bullet List, Ordered List, Blockquote |
| **Insert** | Code Block, Horizontal Rule, Image |
| **History** | Undo, Redo |

### 6.1 Toolbar Behavior

-   Buttons reflect current cursor state (e.g., Bold button highlighted when cursor is inside bold text)
    
-   Buttons toggle formatting on/off for the current selection
    
-   Heading dropdown shows current heading level
    
-   Disabled when in Source-only mode
    

---

## 7\. Slash Commands

Triggered by typing `/` at the beginning of an empty line or paragraph. Shows a floating menu.

| Command | Action |
| --- | --- |
| Heading 1 | Convert block to H1 |
| Heading 2 | Convert block to H2 |
| Heading 3 | Convert block to H3 |
| Paragraph | Convert block to paragraph |
| Bullet List | Start a bullet list |
| Numbered List | Start an ordered list |
| Blockquote | Convert to blockquote |
| Code Block | Insert fenced code block |
| Horizontal Rule | Insert divider |
| Image | Insert image (prompt for URL) |
| Bold | Apply bold to selection |
| Italic | Apply italic to selection |
| Link | Insert link (prompt for URL) |

### 7.1 Slash Command UX

-   Floating menu appears below the `/` character
    
-   Filtered as the user types (e.g., `/head` filters to Heading 1/2/3)
    
-   Navigate with ↑/↓ arrow keys, select with Enter, dismiss with Esc
    
-   Menu disappears on cursor move away or clicking outside
    

---

## 8\. Document Outline Panel

Collapsible panel on the left side. Lists all headings (H1–H6) extracted from the document model.

### 8.1 Features

-   Indented by heading level (H1 flush, H2 indented, etc.)
    
-   Click a heading to scroll the editor canvas to that position
    
-   Active heading highlighted based on scroll position
    
-   Toggle collapsed/expanded with a button or Cmd+B
    
-   Resizable width via drag handle
    

### 8.2 Heading Extraction

-   Walk the document model for all `heading` nodes
    
-   Build a flat list: `{ text, level, position }`
    
-   Update on every document change (debounced 100ms)
    

---

## 9\. Editing Core

### 9.1 Cursor

-   Blinking caret rendered as a thin vertical bar
    
-   Position tracked in the document model (node + offset)
    
-   Movement: arrow keys, Home/End, Cmd+Left/Right (word), Cmd+Up/Down (paragraph)
    
-   Mouse click to position cursor (hit testing via Pretext line/segment positions)
    

### 9.2 Selection

-   Shift+arrow keys to extend selection
    
-   Click-and-drag to select with mouse
    
-   Double-click to select word, triple-click to select paragraph
    
-   Selected text highlighted with background color
    
-   Cmd+A to select all
    

### 9.3 Input

-   Character input inserts at cursor / replaces selection
    
-   Enter creates a new block (paragraph, continues list, etc.)
    
-   Backspace/Delete at block boundaries merges blocks
    
-   Tab in lists indents; Shift+Tab outdents
    
-   Paste: detect Markdown in clipboard and parse, otherwise plain text
    

### 9.4 Undo/Redo

-   Command-pattern history stack
    
-   Group related changes (e.g., typing a word = one undo step, not per-character)
    
-   Cmd+Z to undo, Cmd+Shift+Z to redo
    
-   Toolbar buttons for undo/redo
    

---

## 10\. Source View

### 10.1 Source Pane

-   Raw Markdown text displayed in a `<textarea>` (or Pretext-rendered monospace pane)
    
-   Optional line numbers (toggle button)
    
-   Word wrap on/off toggle
    
-   Syntax: plain text (no markdown syntax highlighting in V1)
    

### 10.2 Split View Sync

-   Editing in WYSIWYG → serializes to Markdown → updates source pane immediately
    
-   Editing in Source → parses Markdown → updates WYSIWYG (debounced 500ms)
    
-   Scroll positions loosely synchronized between panes
    

---

## 11\. Keyboard Shortcuts

| Shortcut | Action |
| --- | --- |
| Cmd+B | Toggle bold |
| Cmd+I | Toggle italic |
| Cmd+E | Toggle inline code |
| Cmd+K | Insert/edit link |
| Cmd+Z | Undo |
| Cmd+Shift+Z | Redo |
| Cmd+Shift+M | Cycle view mode (WYSIWYG → Source → Split) |
| Cmd+A | Select all |
| Tab | Indent list item |
| Shift+Tab | Outdent list item |
| Enter | New block / continue list |
| Backspace | Delete / merge blocks |
| / (at line start) | Open slash command menu |

---

## 12\. Status Bar

Thin bar at the bottom of the editor showing:

-   **Word count** — total words in document
    
-   **Character count** — total characters in document
    
-   Updated on every document change (debounced)
    

---

## 13\. Technical Approach

### 13.1 Pretext Usage

| Use Case | Pretext API |
| --- | --- |
| Paragraph height calculation | `prepare()` + `layout()` |
| Line-by-line rendering | `prepareWithSegments()` + `layoutWithLines()` |
| Cursor hit testing (click → position) | `layoutWithLines()` line geometry |
| Cursor rendering (position → pixel) | Line start/end positions from layout |
| Text selection rectangles | Line segment widths from layout |
| Virtual scrolling (large docs) | `layout()` for off-screen block heights |

### 13.2 DOM Strategy

-   Each block renders as a top-level `<div>` in the editor container
    
-   Inline content rendered as `<span>` elements with appropriate styling
    
-   Cursor is a positioned `<div>` with blinking CSS animation
    
-   Selection highlights are positioned `<div>` overlays
    
-   Content editing via hidden `<textarea>` that captures input + IME
    

### 13.3 Dependencies

| Dependency | Purpose |
| --- | --- |
| `@chenglou/pretext` | Text measurement and layout |
| `marked` (or similar) | Markdown → AST parsing |
| None (vanilla TS) | Everything else |

### 13.4 Dev Setup

```bash
cd pretext-demos
bun install
bun start
# Open http://localhost:3000/pages/markdown-editor
```

Follows the same pattern as other Pretext demos: HTML page + TypeScript entry, Bun dev server, no build step required.

---

## 14\. Deferred Features (V2+)

| Feature | Rationale |
| --- | --- |
| Tables | Complex layout + editing; needs custom block renderer |
| Math/LaTeX (KaTeX) | Requires integrating a math rendering library |
| Callouts/admonitions | Custom block type with variant styling |
| Task lists (checkboxes) | Interactive checkbox state management |
| Syntax highlighting (code blocks) | Needs a tokenizer (highlight.js or similar) |
| Image upload/paste | Requires base64 encoding or blob URL handling |
| Drag-and-drop blocks | Complex hit testing + reordering |
| Collaborative editing | Requires CRDT (Yjs) + presence awareness |
| Print/PDF export | Needs dedicated print stylesheet |
| Mobile UI | Touch events, responsive toolbar, FAB |
| Plugin/extension system | Architecture for community extensions |
| Spell check integration | Native browser spellcheck or custom dictionary |
| Find and replace | Search with keyboard shortcut |