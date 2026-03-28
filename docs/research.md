# Pretext Research & Demo Ideas

## What is Pretext?

**Pretext** (`@chenglou/pretext`) is a pure JavaScript/TypeScript library for multiline text measurement and layout — without ever touching the DOM in the hot path. Created by [Cheng Lou](https://github.com/chenglou) (of React Motion, Reason, and ReScript fame), it was first published on **2026-03-26** and is at version **0.0.2**.

**Repo:** https://github.com/chenglou/pretext
**npm:** `@chenglou/pretext`
**License:** MIT

## The Core Problem

When UI components independently measure text heights with DOM reads like `getBoundingClientRect()` or `offsetHeight`, each read can force **synchronous layout reflow** — one of the most expensive operations in the browser. If reads interleave with writes, the browser can end up relaying out the entire document repeatedly. This is the fundamental bottleneck behind:

- Janky virtual lists that need to "guess" item heights
- Layout shift when new text loads
- Expensive resize handlers
- The inability to do fancy layouts in JS without a performance tax

## How Pretext Solves It

Pretext implements a **two-phase architecture**:

1. **`prepare(text, font)`** — One-time work: normalize whitespace, segment text (handling all Unicode scripts, emoji, bidi), apply glue rules, measure segments via Canvas `measureText()`, and return an opaque cached handle. (~19ms for 500 texts)

2. **`layout(prepared, maxWidth, lineHeight)`** — The cheap hot path: pure arithmetic over cached widths. Returns `{ height, lineCount }`. (~0.09ms for 500 texts — that's **480x faster** than the `prepare` step)

This means resize-driven relayout is essentially free. No DOM reads, no canvas calls, no string work.

## API Surface

### Fast Path (Use Case 1: Height Prediction)
```ts
prepare(text, font, options?) → PreparedText
layout(prepared, maxWidth, lineHeight) → { height, lineCount }
```

### Rich Path (Use Case 2: Manual Line Layout)
```ts
prepareWithSegments(text, font, options?) → PreparedTextWithSegments
layoutWithLines(prepared, maxWidth, lineHeight) → { height, lineCount, lines[] }
walkLineRanges(prepared, maxWidth, onLine) → lineCount  // no string allocation
layoutNextLine(prepared, cursor, maxWidth) → LayoutLine | null  // variable-width streaming
```

### Key Features
- **All scripts supported**: CJK, Arabic (RTL), Thai, Khmer, Myanmar, Hindi, emoji, mixed-bidi
- **Browser-accurate**: 7680/7680 accuracy across Chrome, Safari, Firefox
- **`pre-wrap` mode**: `{ whiteSpace: 'pre-wrap' }` for textarea-like text (spaces, tabs, `\n` preserved)
- **Soft hyphen support**: invisible when unbroken, visible `-` when broken
- **Canvas/SVG/WebGL rendering**: rich APIs return line data you can render anywhere

## Performance Numbers

| Metric | Chrome | Safari |
|---|---|---|
| `prepare()` (500 texts) | 18.85ms | 18.00ms |
| `layout()` (500 texts) | **0.09ms** | 0.12ms |
| DOM batch | 4.05ms | 87.00ms |
| DOM interleaved | 43.50ms | 149.00ms |

The `layout()` hot path is **480x faster** than DOM interleaved measurement on Chrome, and **1,240x faster** on Safari.

## Why This Matters (The Vision)

From Cheng Lou's own notes:

> "If you dig deep enough, 80% of CSS spec could be avoided if userland had better control over text. The paradigm of web layout shoves our text into a single-direction black hole, and to crawl those text metrics back incurs huge maintenance and performance overhead."

Pretext unlocks:
- **Proper virtualization** without guesstimates — know exact heights before rendering
- **Fancy userland layouts**: masonry, JS-driven flexbox, magazine layouts, text-around-shapes
- **Development-time verification** that labels don't overflow (browser-free)
- **Preventing layout shift** when text loads and you want to re-anchor scroll position
- **Canvas/WebGL text rendering** with correct line breaking for games, data viz, image generation
- **The "missing" multiline shrinkwrap** — find the tightest width that preserves line count

---

## Existing Demos (What's Already Built)

### In the Pretext Repo (chenglou/pretext)

| Demo | What It Shows | Key API |
|---|---|---|
| **Accordion** | Expand/collapse with precise CSS transition heights | `prepare()`, `layout()` |
| **Bubbles** | Tight-wrapped chat bubbles via binary-search shrinkwrap | `walkLineRanges()`, `layout()` |
| **Dynamic Layout** | Two-column editorial with SVG logo obstacles, click-to-rotate | `layoutNextLine()`, obstacle carving |
| **Editorial Engine** | Multi-column with 5 physics-driven animated orbs, 60fps reflow | `layoutNextLine()`, obstacle avoidance |
| **Rich Note** | Mixed inline text with chips, code spans, links — atomic wrapping | `layoutNextLine()`, `prepareWithSegments()` |
| **Masonry** | Pinterest-style grid with virtualized rendering, height prediction | `prepare()`, `layout()` |
| **Variable Typographic ASCII** | Particle-driven ASCII art with proportional character mapping | `prepareWithSegments()` |

### In somnai-dreams/pretext-demos

| Demo | What It Shows |
|---|---|
| **The Editorial Engine** | Port of editorial engine with draggable orbs |
| **Shrinkwrap Showdown** | Side-by-side CSS `fit-content` vs pretext tight wrap |
| **Fluid Smoke** | Full-screen fluid simulation as proportional ASCII art |
| **Wireframe Torus** | 3D rotating wireframe rendered as character grid |
| **Variable Typographic ASCII** | Particle system with brightness-mapped characters |
| **Calligram Engine** | Type a word → it renders as a shape made of its own letters |

### Gaps in Current Coverage

What hasn't been demonstrated yet:
- ❌ **Canvas-only text rendering** (all demos render to DOM)
- ❌ **True virtualization at scale** (10k+ items with variable heights)
- ❌ **Book/document pagination** (splitting long text into pages)
- ❌ **Auto-growing textarea** (using `pre-wrap` mode)
- ❌ **Balanced text / optimal width** (finding "nice" widths automatically)
- ❌ **Text around arbitrary shapes** (beyond circles — polygons, SVG paths)
- ❌ **Scroll anchoring** (maintaining position when content changes above)
- ❌ **Tooltip/popover positioning** (knowing height before showing)
- ❌ **Data visualization with text** (labels, annotations on charts)
- ❌ **Responsive card grid** (cards that choose their own optimal width)

---

## Proposed Demo Ideas

### Tier 1: High-Impact Practical Demos

#### 1. 📜 Virtual List — "10,000 Items, Zero Jank"
**What:** A high-performance virtualized list rendering 10,000+ items with variable-height text content. Only visible items are in the DOM. Smooth 60fps scrolling.

**Why this is compelling:** This is THE killer practical use case. Every virtualization library (react-virtualized, tanstack-virtual, etc.) struggles with variable-height items because they need DOM measurements. Pretext eliminates that entirely — you know every item's exact height before rendering a single one.

**Key APIs:** `prepare()`, `layout()`

**The demo:**
- 10,000 text items of varying lengths (tweets, quotes, paragraphs)
- A slider to resize the container width — all 10,000 heights recalculate instantly
- A live counter showing: items in DOM vs total, total layout time, heights computed/sec
- Side-by-side comparison: Pretext-powered vs naive DOM measurement approach
- Bonus: jump-to-item that scrolls to any position instantly (because we know cumulative heights)

---

#### 2. 📖 Book Paginator — "The Digital Page"
**What:** A long-form text (a story or essay) paginated into fixed-size "pages" like an ebook reader. Swipe or click to turn pages. Resize the window and the text repaginates instantly.

**Why this is compelling:** Pagination is a natural product use case (ebook readers, print preview, PDF generation) and shows `layoutNextLine()` streaming beautifully — you fill a page until it's full, then start the next one.

**Key APIs:** `prepareWithSegments()`, `layoutNextLine()`

**The demo:**
- A beautiful reading experience with page numbers, headers
- Responsive: change window size and pages reflow instantly
- Font size control — re-paginate on the fly
- Page count indicator that updates in real-time as you resize
- Rendered on canvas for crisp display (demonstrates canvas rendering)

---

#### 3. 💬 Scroll-Anchored Chat — "Never Lose Your Place"
**What:** A chat UI where messages load above the viewport (like scrolling up in Slack/Discord history). When new old-messages load, the scroll position stays anchored — because we know exact heights before inserting.

**Why this is compelling:** Scroll anchoring is a notoriously hard problem. `scrollTop` shifts when content is inserted above. Browsers have `overflow-anchor` but it's unreliable. Pretext makes it trivial: calculate the total height of new items, adjust `scrollTop` by exactly that amount.

**Key APIs:** `prepare()`, `layout()`

**The demo:**
- A chat window with ~50 visible messages
- "Load earlier messages" button that prepends 20 messages — zero scroll jump
- Messages have varied content: short texts, long paragraphs, emoji, multilingual
- Width slider to see the layout adapt (heights change, scroll position stays anchored)
- Counter showing messages loaded, total height computed

---

#### 4. 📝 Auto-Growing Textarea — "Know Before You Grow"
**What:** A textarea that grows/shrinks to fit its content — with perfectly predicted heights, no flicker, no post-render adjustment.

**Why this is compelling:** Auto-growing textareas are everywhere (chat input, comment boxes, note apps). The standard approach (hidden div measurement or `scrollHeight`) causes layout thrashing. Pretext's `pre-wrap` mode predicts the height from the text alone.

**Key APIs:** `prepare()` with `{ whiteSpace: 'pre-wrap' }`, `layout()`

**The demo:**
- A beautiful note-taking input that grows as you type
- Multiple textareas side by side at different widths
- Shows predicted height vs actual height (should match)
- Handles tabs, newlines, and long words correctly
- Performance counter: measurements/second during typing

---

### Tier 2: Creative & Visually Impressive Demos

#### 5. 🌊 Text Around Shapes — "Flow Like Water"
**What:** Text flowing around arbitrary shapes: a circle, a star, an SVG silhouette, a user-drawn freehand path. The user can draw shapes and text reflows in real-time.

**Why this is compelling:** CSS `shape-outside` is limited and static. Pretext's `layoutNextLine()` with variable widths per line makes arbitrary shape wrapping trivial and dynamic. This is the kind of layout that was previously only possible in InDesign.

**Key APIs:** `prepareWithSegments()`, `layoutNextLine()`

**The demo:**
- A canvas where you can draw shapes with your mouse
- Text from a beautiful passage flows around whatever you draw
- Preset shapes: circle, heart, star, custom SVG
- Drag shapes around and text reflows at 60fps
- Toggle between DOM and canvas rendering

---

#### 6. ⚖️ Balanced Text — "The Perfect Width"
**What:** Cards/labels that automatically find the "most balanced" width — where lines are as equal in length as possible, eliminating ugly widows and orphans.

**Why this is compelling:** CSS has no good way to do this (there's a `text-wrap: balance` that's limited to ~6 lines). Pretext's `walkLineRanges()` lets you binary-search for the optimal width that produces the best visual balance. This is a missing primitive for card UIs, tooltips, and notification badges.

**Key APIs:** `walkLineRanges()`, `layout()`

**The demo:**
- A grid of cards with text content
- Toggle: "CSS default" vs "Pretext balanced"
- Visual score showing "raggedness" (variance in line lengths)
- Live resize — balanced widths update instantly
- Works with any language (show CJK, Arabic, emoji mixing)

---

#### 7. 🎨 Canvas Article Renderer — "Text Without DOM"
**What:** A complete article (headline, body, pull quotes, images) rendered entirely on a `<canvas>` element. No DOM text at all. Looks like a magazine page.

**Why this is compelling:** This demonstrates the "render anywhere" promise. Games, image generators, server-side rendering, OG image generation — they all need canvas text with proper line breaking. This is currently very painful. Pretext makes it straightforward.

**Key APIs:** `prepareWithSegments()`, `layoutWithLines()`, `layoutNextLine()`

**The demo:**
- Beautiful article layout rendered on canvas
- Multiple fonts/sizes (headline, body, caption)
- Text wrapping around a positioned image
- Export as PNG button
- Responsive — resize the canvas and the article reflows

---

#### 8. 🔤 Kinetic Typography — "Words in Motion"
**What:** Animated text where words fly in, assemble into paragraphs, react to mouse movement, and reflow when disturbed. Think motion design meets layout engine.

**Why this is compelling:** Pure visual spectacle that demonstrates the speed of `layout()`. Each frame, hundreds of words are being measured and positioned. It's the kind of thing you'd build in After Effects, running live in the browser at 60fps.

**Key APIs:** `prepareWithSegments()`, `layoutWithLines()`, `layout()`

**The demo:**
- Words fly in from edges and settle into paragraph formation
- Mouse proximity causes words to scatter, then they re-assemble
- Width oscillates gently, causing continuous reflow
- Multiple paragraphs in different languages simultaneously
- FPS counter showing it stays at 60fps throughout

---

### Tier 3: Bonus Ideas (If Time Permits)

#### 9. 🏷️ Smart Tooltips
Tooltips that know their own height before rendering, eliminating the "render → measure → reposition" dance. Show a grid of 100 buttons where hovering shows perfectly positioned tooltips.

#### 10. 📊 Data Viz Labels
A scatter plot or bar chart where every label is measured with Pretext. Labels reposition to avoid overlap, and resize with the chart — all without DOM measurement.

#### 11. 🌐 i18n Layout Tester
Paste text in any language, see it laid out at multiple widths simultaneously. Shows how Pretext handles CJK line breaking, Arabic RTL, Thai word segmentation, and emoji. Great for i18n testing workflows.

---

## Implementation Notes

### Tech Stack
- **Standalone HTML + TypeScript files** matching the pretext repo pattern
- **Bun** as dev server (`bun start` or `bun *.html`)
- **No framework** — vanilla DOM manipulation for clarity
- **`@chenglou/pretext`** imported from npm

### Patterns to Follow (from existing demos)
- `requestAnimationFrame` scheduling with event coalescing
- Wait for `document.fonts.ready` before first measurement
- Extract font/lineHeight from computed styles when matching DOM
- Use CSS custom properties for responsive values
- Pool/reuse DOM nodes instead of recreating
- Keep state minimal — derive everything from `layout()` results

### File Structure Per Demo
```
demos/
  <name>/
    index.html     # HTML structure + styles
    index.ts       # TypeScript logic
```

---

## Recommended Build Order

1. **Virtual List** — highest practical impact, simplest API usage
2. **Balanced Text** — visually surprising, shows `walkLineRanges` power
3. **Canvas Article** — shows "render anywhere", differentiating capability
4. **Auto-Growing Textarea** — demonstrates `pre-wrap`, very practical
5. **Book Paginator** — elegant use of `layoutNextLine` streaming
6. **Text Around Shapes** — creative wow factor
7. **Kinetic Typography** — pure visual spectacle
8. **Scroll-Anchored Chat** — practical but more complex

## References

- [Pretext README](https://github.com/chenglou/pretext/blob/main/README.md)
- [Pretext RESEARCH.md](https://github.com/chenglou/pretext/blob/main/RESEARCH.md) — detailed exploration log
- [Pretext STATUS.md](https://github.com/chenglou/pretext/blob/main/STATUS.md) — accuracy & benchmark dashboard
- [Live demos](https://chenglou.me/pretext/)
- [Community demos](https://somnai-dreams.github.io/pretext-demos/)
- [Sebastian Markbage's text-layout](https://github.com/chenglou/text-layout) — original prototype that inspired pretext
