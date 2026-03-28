/**
 * Markdown Editor — Entry Point
 *
 * Mounts the editor with the requirements doc as sample content.
 */
import { Editor } from './editor.ts'

const sampleMarkdown = `# Pretext Markdown Editor

A standalone WYSIWYG Markdown editor built entirely on **Pretext's** text measurement and layout engine. No React, no Tiptap, no ProseMirror. Pure TypeScript + DOM.

## Features

The editor renders Markdown as rich visual content with:

- A **formatting toolbar** with heading dropdown, inline formatting, and history controls
- A collapsible **document outline** panel listing all headings
- **Slash commands** — type \`/\` at the start of a line to insert blocks
- **Three view modes**: WYSIWYG, Source, and Split
- Full **undo/redo** with grouped operations
- **Light and dark** themes

## How It Works

The rendering pipeline is straightforward:

1. Parse Markdown into a document model (AST) using \`remark\`
2. For each text block, use Pretext's \`prepareWithSegments()\` to measure widths
3. Call \`layoutWithLines()\` to compute line breaks — **pure arithmetic, no DOM reads**
4. Render positioned DOM elements with styled inline spans
5. On edit: update the model, re-render only changed blocks

> The key insight is that Pretext's \`layout()\` is fast enough to call on every keystroke — it's just arithmetic over cached widths.

## Architecture

The editor is built as a collection of independent modules:

### Core Layer
- **types.ts** — Document model, cursor, selection, commands
- **parser.ts** — Markdown → AST via remark
- **serializer.ts** — AST → Markdown string
- **model.ts** — Document mutations (insert, delete, split, merge)
- **history.ts** — Undo/redo with time-based grouping
- **state.ts** — Central state with event bus

### Rendering Layer
- **renderer.ts** — Block-level rendering with Pretext layout
- **cursor.ts** — Custom caret with hit testing
- **selection.ts** — Selection highlights
- **input.ts** — Hidden textarea for keyboard/IME capture

### UI Layer
- **toolbar.ts** — Formatting buttons
- **slash-commands.ts** — Floating command menu
- **outline.ts** — Document heading tree
- **source-view.ts** — Raw Markdown editing pane
- **status-bar.ts** — Word/character counts

## Inline Formatting

The editor supports common Markdown inline formatting:

- **Bold text** with \`Cmd+B\`
- *Italic text* with \`Cmd+I\`
- ~~Strikethrough~~ via the toolbar
- \`inline code\` with \`Cmd+E\`
- [Links](https://github.com/chenglou/pretext) with \`Cmd+K\`

## Code Blocks

\`\`\`typescript
import { prepare, layout } from '@chenglou/pretext'

const prepared = prepare('Hello world 🌍', '16px Inter')
const { height, lineCount } = layout(prepared, 300, 24)

console.log(\`Height: \${height}px, Lines: \${lineCount}\`)
\`\`\`

## Keyboard Shortcuts

| Shortcut | Action |
|----------|--------|
| Cmd+B | Toggle bold |
| Cmd+I | Toggle italic |
| Cmd+E | Toggle code |
| Cmd+Z | Undo |
| Cmd+Shift+Z | Redo |
| Cmd+Shift+M | Cycle view mode |

---

*Built with [Pretext](https://github.com/chenglou/pretext) — pure JavaScript text measurement & layout.*
`

const root = document.getElementById('editor-root')
if (!root) throw new Error('#editor-root not found')

document.fonts.ready.then(() => {
  new Editor(root, sampleMarkdown)
})
