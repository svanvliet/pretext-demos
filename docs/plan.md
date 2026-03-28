# Implementation Plan — Pretext Demos

## Overview

Build 8 demos + a landing page showcasing the value of [@chenglou/pretext](https://github.com/chenglou/pretext). Demos range from practical (virtual list, auto-growing textarea) to creative (kinetic typography, text around shapes). All demos are standalone HTML+TS files using Bun, matching the pattern from the pretext repo.

**Key architectural decision:** Build a shared utility layer first, then parallelize demo construction across background agents.

---

## Project Structure

```
pretext-demos/
├── package.json
├── tsconfig.json
├── bun.lock
├── docs/
│   ├── research.md          # Library research (done)
│   └── plan.md              # This file
├── shared/
│   ├── styles.css           # Design tokens, base styles, control components
│   ├── scheduler.ts         # RAF scheduling + event queue pattern
│   ├── controls.ts          # Slider, toggle, button creation helpers
│   ├── stats.ts             # Metrics/FPS counter display
│   ├── dom-pool.ts          # DOM element pooling utility
│   ├── canvas-text.ts       # Canvas text rendering helpers
│   ├── layout-utils.ts      # Text balance, shrinkwrap, height helpers
│   └── virtual-scroll.ts    # Scroll virtualization helpers
├── demos/
│   ├── index.html           # Landing page
│   ├── virtual-list/
│   │   ├── index.html
│   │   └── index.ts
│   ├── book-paginator/
│   │   ├── index.html
│   │   └── index.ts
│   ├── scroll-chat/
│   │   ├── index.html
│   │   └── index.ts
│   ├── auto-textarea/
│   │   ├── index.html
│   │   └── index.ts
│   ├── text-around-shapes/
│   │   ├── index.html
│   │   └── index.ts
│   ├── balanced-text/
│   │   ├── index.html
│   │   └── index.ts
│   ├── canvas-article/
│   │   ├── index.html
│   │   └── index.ts
│   └── kinetic-typography/
│       ├── index.html
│       └── index.ts
└── tests/
    ├── scheduler.test.ts
    ├── layout-utils.test.ts
    ├── virtual-scroll.test.ts
    └── canvas-text.test.ts
```

---

## Phase 0: Project Setup

### 0.1 — Initialize Project
- `bun init` and configure `package.json` with `@chenglou/pretext` dependency
- Set up `tsconfig.json` matching pretext repo conventions (strict, ESNext, module)
- Add `bun start` script serving all demo HTML files
- Verify basic "hello world" demo imports and calls `prepare()` + `layout()` successfully

### 0.2 — Font Loading
- Download or link the Inter font (used in pretext's own examples) for consistent demos
- Add a font-loading helper that gates rendering on `document.fonts.ready`

---

## Phase 1: Shared Utility Layer

All shared modules must be built and tested before demo work begins. This is the critical path — demos depend on it.

### 1.1 — `shared/styles.css` — Design System

A shared CSS file imported by all demo HTML files. Based on analysis of existing pretext demo conventions:

```
Design tokens:
  Colors: --page, --panel, --ink, --muted, --rule, --accent, --accent-soft
  Typography: --font-sans, --font-serif, --font-mono
  Spacing: --sp-4 through --sp-48
  Radii: --radius-sm (9px), --radius-md (18px), --radius-lg (20px), --radius-full (999px)
  Shadows: --shadow-card
  Transitions: --ease-fast (120ms), --ease-med (180ms)

Base classes:
  .page — centered container, max-width + responsive margins
  .eyebrow — uppercase mono label
  .panel — bordered card with shadow
  .toolbar — flex row with controls
  .metric — pill-shaped stat display
  .grid — responsive 2-column grid

Responsive:
  @media (max-width: 760px) — single column, tighter spacing
  @media (prefers-reduced-motion: reduce) — disable transitions
```

**Tests:** None (CSS, visual verification only).

---

### 1.2 — `shared/scheduler.ts` — RAF Scheduler & Event Queue

The core render loop pattern used by every demo. Extracted from the pattern repeated across all 7 existing pretext demos.

```ts
export type RenderFn = (now: DOMHighResTimeStamp) => boolean | void
// Return true to continue animating, false/void for one-shot renders

export function createScheduler(render: RenderFn): {
  schedule(): void           // Coalesced RAF scheduling
  start(): void              // Start continuous animation loop
  stop(): void               // Stop animation loop
  readonly running: boolean
}

export function createEventQueue<T extends Record<string, unknown>>
  (initial: T): { events: T; drain(): T; reset(): void }
// Queue events from handlers, drain once per render frame
```

**Key behaviors:**
- `schedule()` deduplicates — calling it 10 times before the next frame results in 1 render call
- `start()` / `stop()` manage continuous animation (editorial engine pattern)
- Event queue captures input events, drained exactly once per render cycle
- Resize and scroll events call `schedule()`, never `render()` directly

**Tests:** `tests/scheduler.test.ts`
- Verify deduplication (multiple schedule() calls → one render)
- Verify event queue drain/reset semantics
- Verify start/stop toggle continuous animation

---

### 1.3 — `shared/controls.ts` — UI Control Helpers

Factory functions for creating standard demo controls. Reduces HTML boilerplate.

```ts
export function createSlider(options: {
  label: string
  min: number
  max: number
  value: number
  unit?: string           // e.g. "px", "%"
  onChange: (value: number) => void
}): { element: HTMLElement; setValue(v: number): void; setMax(v: number): void }

export function createToggle(options: {
  labelA: string
  labelB: string
  onChange: (active: boolean) => void
}): { element: HTMLElement; value: boolean }

export function createButton(options: {
  label: string
  onClick: () => void
}): HTMLElement

export function createControlBar(...controls: HTMLElement[]): HTMLElement
// Wraps controls in a .toolbar flex container
```

**Tests:** None (DOM-dependent, visual verification).

---

### 1.4 — `shared/stats.ts` — Metrics & FPS Display

A lightweight stats panel for showing performance metrics in demos.

```ts
export function createStats(metrics: string[]): {
  element: HTMLElement
  update(values: Record<string, string | number>): void
}
// Creates a row of .metric pills, update values by key

export function createFpsCounter(): {
  element: HTMLElement
  tick(now: DOMHighResTimeStamp): void
}
// Rolling FPS display, updated on each tick
```

**Tests:** None (visual verification).

---

### 1.5 — `shared/dom-pool.ts` — DOM Element Pooling

Extracted from the editorial-engine `syncPool` pattern. Manages a pool of reusable DOM nodes.

```ts
export function syncPool<T extends HTMLElement>(
  pool: T[],
  count: number,
  create: () => T,
  parent: HTMLElement
): void
// Grow or shrink pool to exactly `count` nodes.
// New nodes appended to parent; excess nodes removed.

export function getOrCreate<T extends HTMLElement>(
  cache: (T | undefined)[],
  index: number,
  create: (index: number) => T,
  parent: HTMLElement
): T
// Lazy creation pattern from masonry demo.
```

**Tests:** None (DOM-dependent, visual verification).

---

### 1.6 — `shared/canvas-text.ts` — Canvas Text Rendering

**NEW utility** — no existing demo renders text to canvas. This enables the Canvas Article, Book Paginator, and potentially Kinetic Typography demos.

```ts
export function renderLinesToCanvas(
  ctx: CanvasRenderingContext2D,
  lines: LayoutLine[],
  options: {
    x: number
    y: number
    lineHeight: number
    font: string
    color?: string
    align?: 'left' | 'center' | 'right'
  }
): void
// Render an array of LayoutLine objects to a canvas context.

export function renderParagraphToCanvas(
  ctx: CanvasRenderingContext2D,
  text: string,
  options: {
    x: number
    y: number
    maxWidth: number
    lineHeight: number
    font: string
    color?: string
  }
): { height: number; lineCount: number }
// High-level: prepare + layoutWithLines + render. Returns dimensions.

export function measureParagraphHeight(
  text: string,
  font: string,
  maxWidth: number,
  lineHeight: number
): { height: number; lineCount: number }
// Pure measurement, no rendering.
```

**Tests:** `tests/canvas-text.test.ts`
- Verify `measureParagraphHeight` returns correct height/lineCount for known inputs
- Verify consistency between measure and render (same line count)

---

### 1.7 — `shared/layout-utils.ts` — Layout Computation Helpers

Higher-level layout utilities built on pretext's primitives. Powers the Balanced Text, Virtual List, and other demos.

```ts
export function findBalancedWidth(
  prepared: PreparedTextWithSegments,
  maxWidth: number,
  lineHeight: number
): { width: number; lineCount: number; raggedness: number }
// Binary search for the narrowest width that maintains the same line count.
// Returns the "balanced" width + a raggedness score (variance in line widths).

export function computeRaggedness(
  prepared: PreparedTextWithSegments,
  width: number
): number
// Sum of squared differences between each line width and the max line width.
// Lower = more balanced.

export function batchMeasureHeights(
  items: { prepared: PreparedText; maxWidth: number; lineHeight: number }[]
): number[]
// Batch height measurement for virtualization. Returns array of heights.

export function computeCumulativeHeights(heights: number[]): Float64Array
// Prefix sum of heights. Enables O(1) scroll-position-to-item lookup.

export function findItemAtOffset(
  cumulativeHeights: Float64Array,
  offset: number
): number
// Binary search: given a scroll offset, find the item index. O(log n).
```

**Tests:** `tests/layout-utils.test.ts`
- `findBalancedWidth` returns a width ≤ maxWidth that preserves line count
- `computeRaggedness` returns 0 for single-line text
- `batchMeasureHeights` matches individual `layout()` calls
- `computeCumulativeHeights` is a correct prefix sum
- `findItemAtOffset` returns correct indices for edge cases (0, middle, end)

---

### 1.8 — `shared/virtual-scroll.ts` — Scroll Virtualization

The scroll engine for Virtual List and Scroll-Anchored Chat demos.

```ts
export type VirtualItem = {
  index: number
  offset: number    // y position
  height: number
}

export function createVirtualScroller(options: {
  container: HTMLElement
  totalItems: number
  getItemHeight: (index: number) => number
  overscan?: number          // px buffer above/below viewport (default: 200)
  renderItem: (item: VirtualItem) => HTMLElement
  recycleItem?: (element: HTMLElement, item: VirtualItem) => void
}): {
  update(): void              // Recalculate visible items
  scrollToItem(index: number, align?: 'start' | 'center' | 'end'): void
  setTotalItems(count: number): void
  getTotalHeight(): number
  getVisibleRange(): { start: number; end: number }
  destroy(): void
}
```

**Key behaviors:**
- Uses `computeCumulativeHeights` from layout-utils for O(1) offset lookups
- Only renders items in viewport + overscan buffer
- Supports `scrollToItem` for instant jumps (Virtual List "jump to" feature)
- Supports prepending items with scroll anchoring (Scroll Chat)

**Tests:** `tests/virtual-scroll.test.ts`
- Verify visible range calculation for given scroll position + viewport
- Verify `scrollToItem` computes correct scrollTop
- Verify total height matches sum of all item heights

---

## Phase 2: Demos (Parallelizable)

Once the shared layer is complete, all 8 demos can be built in parallel by independent agents. Each demo is self-contained within its own directory.

### Agent Instructions (applies to all demo agents)

Each background agent building a demo should:
1. **Read the shared utilities** to understand available helpers
2. **Create `index.html`** — import shared/styles.css, define demo-specific styles and HTML structure
3. **Create `index.ts`** — implement demo logic using shared utilities + pretext APIs
4. **Follow existing patterns:** RAF scheduler, event queue, font readiness, responsive layout
5. **Include performance metrics** where relevant (layout time, items rendered, etc.)
6. **Test manually** by running `bun start` and verifying in browser

### Dependency Graph

```
Phase 0: Project Setup
    │
    ▼
Phase 1: Shared Layer (sequential)
    ├── 1.1 styles.css
    ├── 1.2 scheduler.ts + tests
    ├── 1.3 controls.ts
    ├── 1.4 stats.ts
    ├── 1.5 dom-pool.ts
    ├── 1.6 canvas-text.ts + tests
    ├── 1.7 layout-utils.ts + tests
    └── 1.8 virtual-scroll.ts + tests
         │
         ▼
Phase 2: Demos (ALL parallelizable) ─────────────────────────────
    ├── 2.1 Virtual List        (needs: scheduler, controls, stats, virtual-scroll, layout-utils)
    ├── 2.2 Book Paginator      (needs: scheduler, controls, canvas-text)
    ├── 2.3 Scroll-Anchored Chat (needs: scheduler, controls, stats, virtual-scroll, layout-utils)
    ├── 2.4 Auto-Growing Textarea (needs: scheduler, controls, stats)
    ├── 2.5 Text Around Shapes  (needs: scheduler, controls, canvas-text)
    ├── 2.6 Balanced Text       (needs: scheduler, controls, stats, layout-utils)
    ├── 2.7 Canvas Article      (needs: scheduler, controls, canvas-text, layout-utils)
    └── 2.8 Kinetic Typography  (needs: scheduler, canvas-text, stats)
         │
         ▼
Phase 3: Landing Page + Polish (sequential)
    └── 3.1 Landing page (index.html)
    └── 3.2 Cross-demo testing + polish
```

---

### 2.1 — Virtual List — "10,000 Items, Zero Jank"

**Purpose:** THE killer practical demo. Shows that pretext enables perfect virtualization without DOM measurement.

**Pretext APIs:** `prepare()`, `layout()`

**Shared deps:** scheduler, controls, stats, virtual-scroll, layout-utils

**Implementation:**

HTML structure:
```
.page
  .intro (eyebrow + title + description)
  .toolbar (width slider, item count display, "jump to" input)
  .stats (items in DOM, total height, layout time, FPS)
  .list-container (scrollable, fixed height)
    .list-spacer (full calculated height)
    .list-viewport (absolutely positioned visible items)
```

TypeScript logic:
1. Generate 10,000 text items (varied lengths — short tweets, medium quotes, long paragraphs)
2. On init: `prepare()` all items, `batchMeasureHeights()` to get all heights, `computeCumulativeHeights()` for prefix sums
3. Create `createVirtualScroller` with the container
4. Width slider: when width changes, re-run `batchMeasureHeights()` (but NOT `prepare()` — that's cached), update virtual scroller
5. "Jump to" input: call `scrollToItem(index)`
6. Stats panel shows: items in DOM / 10,000, total computed height, layout time for full batch, scroll FPS

**Key wow moment:** Drag the width slider and watch all 10,000 heights recalculate in <1ms. Show the timing.

**Metrics to display:**
- `prepare()` time (one-time)
- `layout()` time for 10,000 items (per resize)
- Items currently in DOM vs total
- Scroll FPS

---

### 2.2 — Book Paginator — "The Digital Page"

**Purpose:** Show `layoutNextLine()` streaming — fill pages until full, break, continue.

**Pretext APIs:** `prepareWithSegments()`, `layoutNextLine()`, `layoutWithLines()`

**Shared deps:** scheduler, controls, canvas-text

**Implementation:**

HTML structure:
```
.page
  .intro
  .toolbar (font size slider, page navigation ◀ ▶, page counter "3 / 47")
  .book-container
    canvas#book-canvas (the rendered page)
```

TypeScript logic:
1. Load a long text (a public domain short story, ~5000 words — e.g. generate a compelling sample text or use lorem ipsum in multiple languages)
2. `prepareWithSegments()` the full text
3. Paginate: iterate with `layoutNextLine()`, accumulating lines until page height is full, then start new page
4. Store page break cursors (array of `LayoutCursor`)
5. Render current page to canvas using `canvas-text.ts` helpers
6. Page navigation: simply index into the page break array and re-render from that cursor
7. Font size slider: re-paginate (re-run step 3-4, which is fast since `prepare()` is cached per font)

**Key wow moment:** Change font size and watch the page count update instantly. Resize the window and pages reflow.

**Metrics to display:**
- Total pages
- Current page / total
- Repagination time

---

### 2.3 — Scroll-Anchored Chat — "Never Lose Your Place"

**Purpose:** Demonstrate scroll anchoring — prepend messages above viewport without scroll jumps.

**Pretext APIs:** `prepare()`, `layout()`

**Shared deps:** scheduler, controls, stats, virtual-scroll, layout-utils

**Implementation:**

HTML structure:
```
.page
  .intro
  .chat-container (scrollable, flex column-reverse)
    .chat-messages
      .message (repeating)
    .load-trigger ("Load earlier messages" button at top)
  .stats (messages loaded, total height, anchor accuracy)
```

TypeScript logic:
1. Generate a pool of 500+ messages (varied: short, long, emoji, multilingual, code snippets)
2. Start with 50 messages visible, scrolled to bottom
3. `prepare()` all messages upfront, cache heights via `layout()`
4. "Load earlier" button (or scroll-to-top trigger):
   - Calculate total height of new messages using cached heights (NO DOM measurement)
   - Insert message DOM nodes above current viewport
   - Adjust `scrollTop` by exactly the calculated height delta
   - Result: zero visual scroll jump
5. Width changes: recalculate all heights, adjust positions
6. Each message is a styled bubble (reuse bubbles pattern from pretext repo)

**Key wow moment:** Click "load earlier" repeatedly — the viewport doesn't budge. Compare with a "broken" toggle that shows the jump without anchoring.

**Metrics to display:**
- Messages loaded / total available
- Height prediction accuracy (predicted vs actual after DOM insertion)
- Anchor correction (should be 0px)

---

### 2.4 — Auto-Growing Textarea — "Know Before You Grow"

**Purpose:** Showcase `{ whiteSpace: 'pre-wrap' }` mode for textarea height prediction.

**Pretext APIs:** `prepare()` with `{ whiteSpace: 'pre-wrap' }`, `layout()`

**Shared deps:** scheduler, controls, stats

**Implementation:**

HTML structure:
```
.page
  .intro
  .grid (2-column)
    .panel (narrow textarea — 280px)
      textarea
      .metric (predicted height, actual height, delta)
    .panel (wide textarea — 480px)
      textarea
      .metric (predicted height, actual height, delta)
  .stats (measurements/sec, accuracy)
```

TypeScript logic:
1. Two (or three) textareas at different widths
2. On every `input` event: `prepare(textarea.value, font, { whiteSpace: 'pre-wrap' })` → `layout(prepared, width, lineHeight)`
3. Set textarea height to predicted value (no scrollbar, no post-render adjustment)
4. Also measure actual `scrollHeight` for comparison — show delta (should be 0 or ±1px)
5. Handle tabs, newlines, consecutive spaces correctly (pre-wrap mode)
6. Show a "typing speed" metric — how many measurements per second during fast typing

**Key wow moment:** Type rapidly, paste large text blocks, hit Enter repeatedly — the textarea always has the exact right height, instantly. No flicker.

**Metrics to display:**
- Predicted height vs actual height (delta)
- Measurements per second
- `prepare()` + `layout()` time per keystroke

---

### 2.5 — Text Around Shapes — "Flow Like Water"

**Purpose:** Show `layoutNextLine()` with variable widths per line for arbitrary shape wrapping.

**Pretext APIs:** `prepareWithSegments()`, `layoutNextLine()`

**Shared deps:** scheduler, controls, canvas-text

**Implementation:**

HTML structure:
```
.page
  .intro
  .toolbar (shape selector: circle/heart/star/diamond/freehand, clear button)
  .canvas-container
    canvas#shape-canvas (text + shape rendering)
```

TypeScript logic:
1. Prepare a long beautiful passage (multilingual — English + CJK + Arabic mixed)
2. `prepareWithSegments()` once
3. Shape rendering:
   - Preset shapes defined as functions: `getShapeInterval(y, shapeParams) → { left, right } | null`
   - For each line at y-position, compute available width by subtracting shape's horizontal interval
   - Call `layoutNextLine(prepared, cursor, availableWidth)` with the variable width
4. Freehand drawing:
   - Track mouse/touch points
   - Convert drawn path to a series of horizontal intervals per line band
   - Reflow text around drawn shape on each `pointermove`
5. Render lines to canvas (using canvas-text helpers)
6. Render shape outline as semi-transparent overlay

**Key wow moment:** Draw a freehand shape and watch text reflow around it in real-time. Drag preset shapes around.

**Metrics to display:**
- Lines rendered
- Reflow time per frame

---

### 2.6 — Balanced Text — "The Perfect Width"

**Purpose:** Show `walkLineRanges()` for optimal width search — eliminating widows/orphans.

**Pretext APIs:** `prepareWithSegments()`, `walkLineRanges()`, `layout()`

**Shared deps:** scheduler, controls, stats, layout-utils

**Implementation:**

HTML structure:
```
.page
  .intro
  .toolbar (toggle: CSS default / Balanced, language selector)
  .grid (responsive, multiple cards)
    .card (repeating, ~12 cards)
      .card-text
      .card-meta (raggedness score, line count, width)
```

TypeScript logic:
1. Generate 12 cards with varied text content (different lengths, languages, emoji)
2. For each card:
   - CSS mode: render with `max-width` and let browser handle wrapping
   - Balanced mode: use `findBalancedWidth()` from layout-utils to find optimal width
3. Toggle between modes to see the visual difference
4. Show raggedness score per card (variance in line widths)
5. Show aggregate scores: total raggedness, worst card, improvement percentage
6. On resize: re-balance all cards (should be instant)

**Key wow moment:** Toggle from CSS to Balanced and see every card tighten up beautifully. No more dangling single words on the last line.

**Metrics to display:**
- Per-card: raggedness score, dimensions
- Aggregate: total raggedness improvement (%)
- Computation time for all 12 cards

---

### 2.7 — Canvas Article — "Text Without DOM"

**Purpose:** Render a complete article on canvas — demonstrates "render anywhere" capability.

**Pretext APIs:** `prepareWithSegments()`, `layoutWithLines()`, `layoutNextLine()`

**Shared deps:** scheduler, controls, canvas-text, layout-utils

**Implementation:**

HTML structure:
```
.page
  .intro
  .toolbar (font size, column count 1/2, "Export PNG" button)
  canvas#article-canvas (full article render)
```

TypeScript logic:
1. Define an article structure: headline (large font), byline (italic), body paragraphs (regular), a pull quote (larger, colored), an "image" placeholder (colored rectangle)
2. Multi-font rendering:
   - Headline: `bold 28px Georgia`
   - Byline: `italic 14px "Helvetica Neue"`
   - Body: `16px "Helvetica Neue"`
   - Pull quote: `italic 20px Georgia` with accent color
3. Layout algorithm:
   - Lay out headline at full width → get height
   - Lay out byline below → get height
   - Position image rectangle
   - Flow body text around image using `layoutNextLine()` with variable widths
   - Insert pull quote as a block element between paragraphs
4. Render everything to canvas via `canvas-text.ts`
5. Column mode: split the canvas into 2 columns with a gutter, flow text across columns
6. "Export PNG" button: `canvas.toBlob()` → download

**Key wow moment:** A magazine-quality article layout running entirely on canvas. Change font size or column count and it reflows instantly. Export as an image.

**Metrics to display:**
- Total lines rendered
- Layout computation time
- Canvas render time

---

### 2.8 — Kinetic Typography — "Words in Motion"

**Purpose:** Pure visual spectacle showing the speed of `layout()` — hundreds of words measured and positioned per frame.

**Pretext APIs:** `prepareWithSegments()`, `layoutWithLines()`, `layout()`

**Shared deps:** scheduler, canvas-text, stats

**Implementation:**

HTML structure:
```
.page (full viewport, dark background)
  canvas#kinetic-canvas (full viewport)
  .stats-overlay (FPS, words, reflows/sec)
```

TypeScript logic:
1. A pool of ~8 paragraphs in different languages (English, Japanese, Chinese, Arabic, Thai, Hindi, Korean, Emoji)
2. Each paragraph has a "home" position and current animated position
3. Animation states:
   - **Assembling:** Words fly in from random positions and settle into paragraph layout
   - **Resting:** Paragraphs gently breathe (width oscillates ±20px)
   - **Scattering:** Mouse proximity causes words to push away, then spring back
4. Physics: each word has position + velocity, spring force toward "home" position
5. Per frame:
   - Update word physics
   - For scattered words: render individually at their animated positions
   - For assembled paragraphs: call `layoutWithLines()` at current oscillating width, render lines to canvas
6. Width oscillation means `layout()` is called every frame (demonstrating its speed)
7. Mouse interaction: proximity force pushes words outward, they spring back when mouse moves away

**Key wow moment:** 60fps with hundreds of words being continuously re-laid-out. Move the mouse and watch text explode and reassemble.

**Metrics to display:**
- FPS (should stay at 60)
- Words on screen
- Layout calls per second
- Average layout time

---

## Phase 3: Landing Page & Polish

### 3.1 — Landing Page (`demos/index.html`)

A beautiful index page linking to all 8 demos. Based on the pretext repo's demo index design:

- Eyebrow: "Pretext Demos"
- Title: "What text measurement unlocks"
- Description paragraph
- 2-column grid of cards, each with title + description + link
- Organized in two sections: "Practical" (4 demos) and "Creative" (4 demos)
- Responsive single-column on mobile

### 3.2 — Cross-Demo Testing & Polish

- Verify all demos load and render correctly
- Test responsive behavior at 320px, 768px, 1024px, 1440px viewports
- Verify `document.fonts.ready` handling in all demos
- Performance spot-check: confirm no layout thrashing in any demo
- Cross-browser check: Chrome + Safari + Firefox basic smoke test
- Fix any visual inconsistencies between demos

---

## Test Plan

**Scope:** Light testing — snapshot the layout math in shared utilities, skip visual/DOM tests.

### Tests to Write

| File | What's Tested | Key Assertions |
|---|---|---|
| `tests/scheduler.test.ts` | RAF deduplication, event queue semantics | Multiple schedule() → 1 render; drain clears queue |
| `tests/layout-utils.test.ts` | Balance search, raggedness, batch heights, cumulative heights, binary search | Correct balanced width; prefix sum accuracy; edge cases |
| `tests/virtual-scroll.test.ts` | Visible range calc, scrollToItem, total height | Correct visible items for scroll position; jump accuracy |
| `tests/canvas-text.test.ts` | Paragraph measurement consistency | Height matches `layout()` directly; lineCount correct |

**Run with:** `bun test`

---

## Execution Strategy

### Sequential Work (single agent)
1. Phase 0 — Project setup (~5 min)
2. Phase 1 — Shared utilities + tests (~30 min)

### Parallel Work (8 background agents)
3. Phase 2 — All 8 demos launch simultaneously once Phase 1 is complete
   - Each agent receives: the full shared utility source, the demo spec from this plan, and the pretext API reference
   - Each agent creates `index.html` + `index.ts` for its assigned demo
   - Each agent verifies its demo runs with `bun start`

### Sequential Work (single agent)
4. Phase 3 — Landing page + cross-demo polish (~15 min)

### Agent Progress Reporting

Each background agent should report status by logging to stdout at key milestones:
- `[STARTED] Demo: {name}`
- `[HTML] Created index.html`
- `[TS] Created index.ts — {brief description of approach}`
- `[DONE] Demo: {name} — ready for review`

The orchestrating agent should track overall progress and relay it to the user.

---

## Content & Data Sources

Each demo needs sample text content. Sources:

| Demo | Content Needed | Source |
|---|---|---|
| Virtual List | 10,000 short-to-long texts | Generated: mix of quotes, sentences, paragraphs in multiple lengths |
| Book Paginator | One long text (~5000 words) | Generated: a compelling sample passage or use multilingual lorem |
| Scroll Chat | 500+ chat messages | Generated: realistic chat messages with emoji, links, multilingual |
| Auto-Textarea | Pre-filled examples | Hardcoded: code snippet, poem, multilingual paragraph |
| Text Around Shapes | One long passage | Generated: beautiful multilingual passage |
| Balanced Text | 12 varied card texts | Hardcoded: quotes, headlines, descriptions in multiple lengths |
| Canvas Article | Article with headline, body, quote | Hardcoded: a short article about text layout |
| Kinetic Typography | 8 paragraphs in different scripts | Hardcoded: one paragraph per language/script |

---

## Risk Mitigation

| Risk | Mitigation |
|---|---|
| Canvas text rendering may have subtle font differences from DOM | Document known differences; use consistent font across demos |
| `pre-wrap` mode is new (v0.0.2) and may have edge cases | Test thoroughly in auto-textarea demo; document any issues |
| 10,000 items `prepare()` may be slow on initial load | Show loading indicator; prepare in batches if needed |
| Freehand drawing perf in text-around-shapes | Debounce/throttle path updates; simplify path to intervals |
| Cross-browser differences in canvas rendering | Focus on Chrome; note browser-specific issues in demo UI |
