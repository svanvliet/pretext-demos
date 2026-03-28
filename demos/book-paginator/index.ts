import {
  prepareWithSegments,
  layoutNextLine,
  type PreparedTextWithSegments,
  type LayoutLine,
} from '../../shared/canvas-text.ts'
import { type LayoutCursor } from '@chenglou/pretext'
import { createScheduler, onFontsReady } from '../../shared/scheduler.ts'
import { createSlider, createButton, createToolbar, createSeparator } from '../../shared/controls.ts'
import { createStats } from '../../shared/stats.ts'

// ── Sample text ─────────────────────────────────────────────────
const BOOK_TEXT = `The art of typography is, at its core, the art of making language visible. Long before the first pixel flickered on a cathode ray tube, scribes bent over parchment with quill and ink, shaping letters that would carry meaning across centuries. Each stroke was deliberate; each flourish served a purpose. The height of an ascender, the depth of a descender, the width of a counter — these were not arbitrary choices but the accumulated wisdom of generations of craftsmen who understood that the shape of a letter is inseparable from the meaning it conveys.

When Johannes Gutenberg assembled his first movable type in the 1440s, he did not simply invent a new technology. He inaugurated a revolution in how human beings relate to the written word. Suddenly, a page of text was not the unique product of a single hand but a repeatable, mechanical artifact. This repeatability demanded standardization: consistent letter forms, uniform spacing, predictable line lengths. The compositor at his case of type became the first typographer, and the decisions he made — which font to set, how wide to make the measure, how much leading to place between lines — these decisions shaped the reading experience of millions.

Consider for a moment the paragraph you are reading now. Your eye does not process each letter individually. Instead, it leaps forward in quick jumps called saccades, landing on clusters of characters and recognizing word shapes almost instantaneously. The spacing between words creates rivers of white that guide your eye along each line. The regularity of the line length gives your eye a predictable target for each return sweep. Every aspect of this experience — the font, the size, the leading, the measure — has been carefully chosen to minimize friction between the text and your comprehension of it.

The transition from metal type to phototypesetting in the mid-twentieth century brought new freedoms and new challenges. Letters were no longer physical objects with fixed dimensions; they were images on film that could be scaled, compressed, and manipulated. Kerning, which had required the laborious filing of metal sorts, became a simple numerical adjustment. But this freedom came at a cost: without the physical constraints of metal type, designers could set text in ways that were technically possible but typographically disastrous. Tight leading, extreme tracking, and novelty fonts proliferated, and the discipline that centuries of metal type had enforced began to erode.

The digital revolution accelerated this trend. Desktop publishing software gave everyone access to thousands of fonts and the ability to set type with pixel-level precision. But few users understood the principles that made text readable. They confused legibility — the ability to distinguish individual characters — with readability — the ease with which a block of text can be consumed. A font might be perfectly legible at any size, yet produce exhausting, unreadable paragraphs when set with the wrong leading, measure, or alignment.

Today we find ourselves in yet another transition. Text is no longer confined to fixed pages or static screens. It flows across devices of every size, from watches to wall-mounted displays. It adapts to user preferences for font size, weight, and spacing. It must accommodate scripts that read right to left, top to bottom, or in complex bidirectional mixtures. The challenge for modern typography is not merely aesthetic but computational: how do we lay out text quickly enough to respond to every resize event, every font change, every dynamic content update, while maintaining the typographic quality that makes extended reading a pleasure rather than a chore?

This is where the mathematics of text layout becomes essential. At the heart of every text layout engine is an algorithm that answers a deceptively simple question: given a string of text, a font, and a maximum width, where should each line break? The naive approach — break at the last space that fits within the width — works surprisingly well for most Latin text. But it fails for languages without spaces, like Chinese and Japanese. It struggles with long words in languages like German. It produces ragged right margins that experienced typographers find unacceptable. More sophisticated algorithms consider the paragraph as a whole, balancing the lengths of all lines to minimize the total "badness" of the layout.

The Knuth-Plass algorithm, developed by Donald Knuth and Michael Plass for the TeX typesetting system, remains the gold standard for paragraph optimization. It models the problem as a shortest-path search through a graph of possible breakpoints, where the cost of each edge reflects the visual quality of the resulting line. This approach produces layouts of extraordinary quality, but at a computational cost that scales with the number of possible breakpoints. For interactive applications that must reflow text in response to user actions, a balance must be struck between quality and speed.

Modern layout engines achieve this balance through a combination of techniques. Pre-computed character widths eliminate expensive font metric lookups during layout. Incremental algorithms reflow only the text that has actually changed. Caching strategies remember previous layouts and reuse them when conditions permit. The result is text that appears to reflow instantaneously, even on modest hardware, even for documents containing thousands of paragraphs.

But speed alone is not enough. A layout engine must also handle the countless edge cases that real-world text presents. Hyphenation requires dictionaries for every supported language. Ligatures demand context-sensitive glyph substitution. Bidirectional text — an English quotation embedded in an Arabic paragraph, for example — requires the Unicode Bidirectional Algorithm, a specification of formidable complexity. Emoji, with their skin tone modifiers, gender indicators, and zero-width joiners, form composite grapheme clusters that must be treated as single visual units. Each of these features adds complexity, and the interactions between them create a combinatorial explosion of cases that must be handled correctly.

The story of typography is ultimately a story about care. Care for the reader, whose time and attention are precious. Care for the text, which deserves to be presented with clarity and grace. Care for the craft, which rewards deep knowledge and punishes shortcuts. In an age of infinite content and shrinking attention spans, the typographer's mission is more important than ever: to make reading not merely possible but effortless, not merely informative but beautiful. Every well-set line is a small act of respect for the reader, an acknowledgment that their experience matters, that the words on the page — or the screen — deserve to be encountered in the best possible form.`

// ── Constants ───────────────────────────────────────────────────
const MARGIN = 48
const PAGE_BG = '#fffdf8'
const TEXT_COLOR = '#2c2520'
const MUTED_COLOR = '#8a7e74'
const FONT_FAMILY = 'Georgia, "Times New Roman", serif'
const HEADER_TEXT = 'The Art of Typography'

// ── State ───────────────────────────────────────────────────────
let fontSize = 16
let lineHeight = fontSize * 1.6
let font = `${fontSize}px ${FONT_FAMILY}`
let currentPage = 0
let totalPages = 0

let prepared: PreparedTextWithSegments
let pageBreaks: LayoutCursor[] = []

const canvas = document.getElementById('page-canvas') as HTMLCanvasElement
const ctx = canvas.getContext('2d')!
const container = document.getElementById('canvas-container')!

// ── Canvas sizing ───────────────────────────────────────────────
function getCanvasDisplaySize(): { w: number; h: number } {
  const maxW = Math.min(600, container.clientWidth - 16)
  return { w: maxW, h: Math.round(maxW * 1.35) }
}

function sizeCanvas(): void {
  const { w, h } = getCanvasDisplaySize()
  const dpr = devicePixelRatio
  canvas.width = Math.round(w * dpr)
  canvas.height = Math.round(h * dpr)
  canvas.style.width = `${w}px`
  canvas.style.height = `${h}px`
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
}

// ── Pagination ──────────────────────────────────────────────────
function paginate(): number {
  const t0 = performance.now()
  const { w, h } = getCanvasDisplaySize()
  const contentWidth = w - MARGIN * 2
  const headerHeight = fontSize * 0.8 + 12
  const footerHeight = 24
  const contentHeight = h - MARGIN * 2 - headerHeight - footerHeight

  pageBreaks = [{ segmentIndex: 0, graphemeIndex: 0 }]

  let cursor: LayoutCursor = { segmentIndex: 0, graphemeIndex: 0 }
  let linesOnPage = 0
  const maxLinesPerPage = Math.floor(contentHeight / lineHeight)

  while (true) {
    const line = layoutNextLine(prepared, cursor, contentWidth)
    if (line === null) break
    linesOnPage++
    cursor = line.end
    if (linesOnPage >= maxLinesPerPage) {
      pageBreaks.push(cursor)
      linesOnPage = 0
    }
  }

  totalPages = pageBreaks.length
  const elapsed = performance.now() - t0
  return elapsed
}

// ── Rendering ───────────────────────────────────────────────────
function renderPage(): void {
  const { w, h } = getCanvasDisplaySize()

  // Background
  ctx.fillStyle = PAGE_BG
  ctx.beginPath()
  ctx.roundRect(0, 0, w, h, 12)
  ctx.fill()

  // Subtle inner border
  ctx.strokeStyle = 'rgba(54, 40, 23, 0.08)'
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.roundRect(0.5, 0.5, w - 1, h - 1, 12)
  ctx.stroke()

  const contentWidth = w - MARGIN * 2

  // Header
  ctx.save()
  ctx.font = `italic ${fontSize * 0.7}px ${FONT_FAMILY}`
  ctx.fillStyle = MUTED_COLOR
  ctx.textBaseline = 'top'
  const headerW = ctx.measureText(HEADER_TEXT).width
  ctx.fillText(HEADER_TEXT, MARGIN + (contentWidth - headerW) / 2, MARGIN)
  // Header rule
  ctx.strokeStyle = 'rgba(54, 40, 23, 0.10)'
  ctx.lineWidth = 0.5
  ctx.beginPath()
  ctx.moveTo(MARGIN, MARGIN + fontSize * 0.8 + 4)
  ctx.lineTo(w - MARGIN, MARGIN + fontSize * 0.8 + 4)
  ctx.stroke()
  ctx.restore()

  const headerHeight = fontSize * 0.8 + 12
  const footerHeight = 24
  const contentHeight = h - MARGIN * 2 - headerHeight - footerHeight
  const maxLinesPerPage = Math.floor(contentHeight / lineHeight)

  // Body text
  const startCursor = pageBreaks[currentPage]!

  ctx.save()
  ctx.font = font
  ctx.fillStyle = TEXT_COLOR
  ctx.textBaseline = 'top'

  let cursor: LayoutCursor = { ...startCursor }
  const textY = MARGIN + headerHeight

  for (let i = 0; i < maxLinesPerPage; i++) {
    const line = layoutNextLine(prepared, cursor, contentWidth)
    if (line === null) break
    ctx.fillText(line.text, MARGIN, textY + i * lineHeight)
    cursor = line.end
  }
  ctx.restore()

  // Footer — page number
  ctx.save()
  ctx.font = `${fontSize * 0.65}px ${FONT_FAMILY}`
  ctx.fillStyle = MUTED_COLOR
  ctx.textBaseline = 'bottom'
  const pageLabel = `— ${currentPage + 1} —`
  const labelW = ctx.measureText(pageLabel).width
  ctx.fillText(pageLabel, MARGIN + (contentWidth - labelW) / 2, h - MARGIN + 8)
  ctx.restore()
}

// ── Controls ────────────────────────────────────────────────────
const pageInfo = document.createElement('span')
pageInfo.className = 'page-info'

function updatePageInfo(): void {
  pageInfo.textContent = `Page ${currentPage + 1} / ${totalPages}`
}

function goToPage(page: number): void {
  currentPage = Math.max(0, Math.min(totalPages - 1, page))
  updatePageInfo()
  scheduler.schedule()
}

const fontSlider = createSlider({
  label: 'Font size',
  min: 12,
  max: 28,
  value: fontSize,
  step: 1,
  unit: 'px',
  onChange(value: number) {
    fontSize = value
    lineHeight = fontSize * 1.6
    font = `${fontSize}px ${FONT_FAMILY}`
    rebuildAndRender()
  },
})

const prevBtn = createButton('◀ Prev', () => goToPage(currentPage - 1))
const nextBtn = createButton('Next ▶', () => goToPage(currentPage + 1))

const toolbar = createToolbar(
  fontSlider.element,
  createSeparator(),
  prevBtn,
  pageInfo,
  nextBtn,
)
document.getElementById('toolbar-mount')!.appendChild(toolbar)

// ── Stats ───────────────────────────────────────────────────────
const stats = createStats(['Total pages', 'Paginate', 'Prepare'])
document.getElementById('stats-mount')!.appendChild(stats.element)

// ── Scheduler ───────────────────────────────────────────────────
const scheduler = createScheduler(() => {
  renderPage()
})

// ── Rebuild pipeline ────────────────────────────────────────────
function rebuildAndRender(): void {
  const t0 = performance.now()
  prepared = prepareWithSegments(BOOK_TEXT, font)
  const prepareTime = performance.now() - t0

  sizeCanvas()
  const paginateTime = paginate()

  // Clamp current page
  if (currentPage >= totalPages) currentPage = totalPages - 1
  if (currentPage < 0) currentPage = 0

  updatePageInfo()
  stats.update({
    'Total pages': `${totalPages}`,
    'Paginate': `${paginateTime.toFixed(1)}ms`,
    'Prepare': `${prepareTime.toFixed(1)}ms`,
  })
  scheduler.schedule()
}

// ── Keyboard navigation ─────────────────────────────────────────
document.addEventListener('keydown', (e) => {
  if (e.key === 'ArrowLeft') {
    e.preventDefault()
    goToPage(currentPage - 1)
  } else if (e.key === 'ArrowRight') {
    e.preventDefault()
    goToPage(currentPage + 1)
  }
})

// ── Resize handling ─────────────────────────────────────────────
let resizeTimeout: ReturnType<typeof setTimeout> | null = null
window.addEventListener('resize', () => {
  if (resizeTimeout !== null) clearTimeout(resizeTimeout)
  resizeTimeout = setTimeout(() => {
    rebuildAndRender()
  }, 100)
})

// ── Init ────────────────────────────────────────────────────────
onFontsReady(scheduler)
prepared = prepareWithSegments(BOOK_TEXT, font)
sizeCanvas()
paginate()
updatePageInfo()
stats.update({ 'Total pages': `${totalPages}` })

// Wait for fonts then do a proper first render
document.fonts.ready.then(() => {
  rebuildAndRender()
})
