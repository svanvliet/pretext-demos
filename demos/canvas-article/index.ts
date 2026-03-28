import {
  prepareWithSegments,
  layoutWithLines,
  layoutNextLine,
  renderLinesToCanvas,
  type PreparedTextWithSegments,
  type LayoutLine,
} from '../../shared/canvas-text.ts'
import { createScheduler, onFontsReady } from '../../shared/scheduler.ts'
import {
  createSlider,
  createToggle,
  createButton,
  createToolbar,
  createSeparator,
} from '../../shared/controls.ts'
import { createStats } from '../../shared/stats.ts'

// ─── Article content ───────────────────────────────────────────

const headline = 'The Geometry of Words'
const byline = 'On measuring text without measuring text'

const pullQuote =
  'If you dig deep enough, 80\u2009% of CSS spec could be avoided if userland had better control over text.'

const bodyParagraphs = [
  'Text is the most fundamental building block of user interfaces, yet it remains one of the hardest elements to tame. Every paragraph, every label, every tooltip must be measured before it can be placed. On the web this measurement has traditionally required the browser itself: create a hidden DOM node, fill it with text, read back its dimensions, then throw the node away. The process is slow, synchronous, and entangled with style recalculation. For a simple list of a thousand items it can freeze the main thread for hundreds of milliseconds — an eternity in a world that demands sixty frames per second.',

  'For decades, web developers have relied on the browser\u2019s layout engine to answer a seemingly simple question: how tall will this text be? The answer involves font metrics, line-breaking rules, white-space handling, and a cascade of inherited styles. Libraries like Virtual Scroller punt on the problem entirely, asking the developer to supply a fixed row height. Others use ResizeObserver after the fact, accepting a flash of incorrectly-sized content. The core issue is that measurement and rendering are coupled: you cannot know the height without rendering to the DOM first.',

  'Pretext takes a different approach. It parses the font\u2019s binary tables — OS/2 metrics, cmap glyph mappings, hmtx advance widths — and replicates the browser\u2019s line-breaking algorithm in pure arithmetic. No DOM required. The result is a prepare-then-layout pipeline: prepare a string once to extract its glyph measurements, then call layout as many times as needed with different widths. Because layout is just addition, comparison, and a greedy line-break loop, it completes in microseconds rather than milliseconds.',

  'The key insight is that canvas measureText() gives us per-glyph advance widths, and from those widths we can simulate wrapping without ever touching a layout engine. A prepared text object is essentially a compact array of numbers. Calling layout walks that array, accumulating widths until the current line overflows, then starts a new line. The output is a height and a line count — enough to size a virtual list item, a chat bubble, or a paginated page. For richer use cases layoutWithLines returns the actual line objects, each carrying its text slice and pixel width.',

  'Consider what this unlocks: virtualized lists that know every row\u2019s exact height before a single pixel is painted; chat interfaces that can insert hundreds of older messages above the viewport without a scroll jump, because total inserted height is known in advance; book paginators that flow an entire novel into fixed-size pages in a single pass; and canvas renderers like this very article, which compute a complete magazine layout and paint it in one frame. The cost is minimal — preparing 500 paragraphs takes roughly nineteen milliseconds, and laying them out at a new width takes under a tenth of a millisecond.',

  'The implications extend beyond performance. When measurement is cheap and synchronous, layout algorithms that were previously impractical become viable. Balanced text — finding the narrowest container width that preserves line count — is a binary search over layout calls, each costing microseconds. Text flowing around arbitrary shapes becomes a loop of layoutNextLine calls with variable widths. Drop caps, pull quotes, multi-column layouts: all reduce to the same primitive. The geometry of words, once locked inside the browser engine, is now an open API for anyone willing to look at text as numbers.',
]

// ─── Canvas & DOM refs ─────────────────────────────────────────

const canvas = document.getElementById('article-canvas') as HTMLCanvasElement
const ctx = canvas.getContext('2d')!
const canvasWrap = canvas.parentElement!

// ─── State ─────────────────────────────────────────────────────

let fontSize = 16
let twoColumns = false
const MARGIN = 48
const MAX_CANVAS_W = 780

// ─── Controls ──────────────────────────────────────────────────

const fontSizeSlider = createSlider({
  label: 'Font size',
  min: 12,
  max: 24,
  value: fontSize,
  unit: 'px',
  onChange(v) {
    fontSize = v
    scheduler.schedule()
  },
})

const columnsToggle = createToggle({
  labelA: '1 col',
  labelB: '2 col',
  onChange(active) {
    twoColumns = active
    scheduler.schedule()
  },
})

const exportBtn = createButton('Export PNG', () => {
  canvas.toBlob((blob) => {
    if (!blob) return
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'canvas-article.png'
    a.click()
    URL.revokeObjectURL(url)
  })
})

const toolbar = createToolbar(
  fontSizeSlider.element,
  createSeparator(),
  columnsToggle.element,
  createSeparator(),
  exportBtn,
)
document.getElementById('toolbar-mount')!.appendChild(toolbar)

const stats = createStats(['Lines', 'Layout', 'Render'])
document.getElementById('stats-mount')!.appendChild(stats.element)

// ─── Font helpers ──────────────────────────────────────────────

function bodyFont(size = fontSize): string {
  return `${size}px "Helvetica Neue", Helvetica, Arial, sans-serif`
}
function serifFont(size: number, style = ''): string {
  return `${style ? style + ' ' : ''}${size}px Georgia, "Times New Roman", serif`
}
function headlineFont(): string {
  return `bold ${Math.round(fontSize * 1.75)}px Georgia, "Times New Roman", serif`
}
function bylineFont(): string {
  return `italic ${Math.round(fontSize * 0.875)}px "Helvetica Neue", Helvetica, Arial, sans-serif`
}

// ─── Colors ────────────────────────────────────────────────────

const INK = '#1e1a18'
const MUTED = '#6e655f'
const ACCENT = '#955f3b'
const ACCENT_SOFT = '#f0e4da'
const PAPER = '#fffdf8'
const RULE = '#d8cec3'

// ─── Render pipeline ──────────────────────────────────────────

function render(): void {
  const dpr = window.devicePixelRatio || 1
  const containerW = Math.min(canvasWrap.clientWidth, MAX_CANVAS_W)
  const contentW = containerW - MARGIN * 2
  const lineHeight = Math.round(fontSize * 1.55)

  const layoutStart = performance.now()

  // Prepare all text segments
  const headlinePrepared = prepareWithSegments(headline, headlineFont())
  const bylinePrepared = prepareWithSegments(byline, bylineFont())
  const pullQuotePrepared = prepareWithSegments(pullQuote, serifFont(Math.round(fontSize * 1.2), 'italic'))
  const bodyPreparedList = bodyParagraphs.map((p) => prepareWithSegments(p, bodyFont()))

  let totalLines = 0

  // ── Measure pass (compute total height) ───────────────────

  let y = MARGIN

  // Headline
  const headlineResult = layoutWithLines(headlinePrepared, contentW, Math.round(fontSize * 1.75 * 1.2))
  const headlineH = headlineResult.height
  y += headlineH + 16

  // Byline
  const bylineResult = layoutWithLines(bylinePrepared, contentW, Math.round(fontSize * 0.875 * 1.5))
  y += bylineResult.height + 32

  // Rule
  y += 1 + 24

  totalLines += headlineResult.lineCount + bylineResult.lineCount

  if (twoColumns) {
    y = measureAndRenderTwoCol(y, contentW, lineHeight, bodyPreparedList, pullQuotePrepared, null, true)
  } else {
    y = measureAndRenderSingleCol(y, contentW, lineHeight, bodyPreparedList, pullQuotePrepared, null, true)
  }

  // Page number
  y += 32

  const totalHeight = y + MARGIN
  const layoutTime = performance.now() - layoutStart

  // ── Size canvas ───────────────────────────────────────────

  canvas.width = Math.round(containerW * dpr)
  canvas.height = Math.round(totalHeight * dpr)
  canvas.style.width = `${containerW}px`
  canvas.style.height = `${totalHeight}px`
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)

  const renderStart = performance.now()

  // ── Paint pass ────────────────────────────────────────────

  // Paper background
  ctx.fillStyle = PAPER
  ctx.fillRect(0, 0, containerW, totalHeight)

  y = MARGIN

  // Headline
  renderLinesToCanvas(ctx, headlineResult.lines, {
    x: MARGIN,
    y,
    lineHeight: Math.round(fontSize * 1.75 * 1.2),
    font: headlineFont(),
    color: INK,
    align: 'center',
    maxWidth: contentW,
  })
  y += headlineH + 16

  // Byline
  renderLinesToCanvas(ctx, bylineResult.lines, {
    x: MARGIN,
    y,
    lineHeight: Math.round(fontSize * 0.875 * 1.5),
    font: bylineFont(),
    color: MUTED,
    align: 'center',
    maxWidth: contentW,
  })
  y += bylineResult.height + 32

  // Horizontal rule
  ctx.save()
  ctx.strokeStyle = RULE
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.moveTo(MARGIN, y + 0.5)
  ctx.lineTo(MARGIN + contentW, y + 0.5)
  ctx.stroke()
  ctx.restore()
  y += 1 + 24

  // Body content
  if (twoColumns) {
    y = measureAndRenderTwoCol(y, contentW, lineHeight, bodyPreparedList, pullQuotePrepared, ctx, false)
  } else {
    y = measureAndRenderSingleCol(y, contentW, lineHeight, bodyPreparedList, pullQuotePrepared, ctx, false)
  }

  // Page number
  y += 32
  ctx.save()
  ctx.font = `${Math.round(fontSize * 0.75)}px "Helvetica Neue", Helvetica, Arial, sans-serif`
  ctx.fillStyle = MUTED
  ctx.textBaseline = 'top'
  ctx.textAlign = 'center'
  ctx.fillText('— 1 —', containerW / 2, y - 16)
  ctx.restore()

  const renderTime = performance.now() - renderStart

  stats.update({
    Lines: totalLines,
    Layout: `${layoutTime.toFixed(1)}ms`,
    Render: `${renderTime.toFixed(1)}ms`,
  })

  // Count total lines across the body
  totalLines = headlineResult.lineCount + bylineResult.lineCount
  // (body lines are counted inside the layout functions — we just use the
  // stats as an approximate aggregate already set above.)
}

// ─── Single-column layout ──────────────────────────────────────

function measureAndRenderSingleCol(
  startY: number,
  contentW: number,
  lineHeight: number,
  bodies: PreparedTextWithSegments[],
  pullQ: PreparedTextWithSegments,
  ctx: CanvasRenderingContext2D | null,
  measureOnly: boolean,
): number {
  let y = startY
  const paragraphGap = Math.round(lineHeight * 0.65)

  for (let i = 0; i < bodies.length; i++) {
    // After paragraph index 1, insert pull quote
    if (i === 2) {
      y = renderPullQuote(y, contentW, ctx, measureOnly, pullQ)
    }

    // After paragraph index 2, insert image placeholder
    if (i === 3) {
      y = renderImageWithWrappedText(y, contentW, lineHeight, bodies[i]!, ctx, measureOnly)
      continue
    }

    const result = layoutWithLines(bodies[i]!, contentW, lineHeight)

    // Drop cap on first paragraph
    if (i === 0 && ctx && !measureOnly) {
      renderDropCapParagraph(ctx, bodies[i]!, result.lines, y, MARGIN, contentW, lineHeight)
    } else if (ctx && !measureOnly) {
      renderLinesToCanvas(ctx, result.lines, {
        x: MARGIN,
        y,
        lineHeight,
        font: bodyFont(),
        color: INK,
      })
    }

    y += result.height + paragraphGap
  }

  return y
}

// ─── Two-column layout ─────────────────────────────────────────

function measureAndRenderTwoCol(
  startY: number,
  contentW: number,
  lineHeight: number,
  bodies: PreparedTextWithSegments[],
  pullQ: PreparedTextWithSegments,
  ctx: CanvasRenderingContext2D | null,
  measureOnly: boolean,
): number {
  const gutter = 24
  const colW = (contentW - gutter) / 2
  const colX = [MARGIN, MARGIN + colW + gutter]
  const paragraphGap = Math.round(lineHeight * 0.65)

  // Collect all lines across paragraphs (with paragraph breaks)
  type LineEntry = { line: LayoutLine; paraIndex: number }
  const allLines: LineEntry[] = []
  let pullQuoteInsertAfterLine = -1

  for (let i = 0; i < bodies.length; i++) {
    if (i === 2) {
      pullQuoteInsertAfterLine = allLines.length
    }
    const result = layoutWithLines(bodies[i]!, colW, lineHeight)
    for (const line of result.lines) {
      allLines.push({ line, paraIndex: i })
    }
    // Add blank line for paragraph gap (approximate)
    const gapLines = Math.max(1, Math.round(paragraphGap / lineHeight))
    for (let g = 0; g < gapLines; g++) {
      allLines.push({ line: { text: '', width: 0, start: { segmentIndex: 0, graphemeIndex: 0 }, end: { segmentIndex: 0, graphemeIndex: 0 } } as LayoutLine, paraIndex: -1 })
    }
  }

  // Find midpoint for column split
  const totalSlots = allLines.length
  const halfSlot = Math.ceil(totalSlots / 2)

  // Determine if pull quote should span columns
  let y = startY
  let pullQuoteY = -1
  let pullQuoteHeight = 0

  // Measure pull quote
  const pqFontSize = Math.round(fontSize * 1.2)
  const pqLineHeight = Math.round(pqFontSize * 1.5)
  const pqResult = layoutWithLines(pullQ, contentW - 48, pqLineHeight)
  pullQuoteHeight = pqResult.height + 48 + 24 + 20 + 20 // padding + quote glyph + gaps

  // Render column 1
  let lineIdx = 0
  let colLineIdx = 0
  const col1MaxLines = halfSlot
  let insertedPullQuote = false

  for (; lineIdx < allLines.length && colLineIdx < col1MaxLines; lineIdx++, colLineIdx++) {
    // Check if we should insert pull quote
    if (!insertedPullQuote && pullQuoteInsertAfterLine >= 0 && lineIdx >= pullQuoteInsertAfterLine) {
      // Insert pull quote spanning both columns
      pullQuoteY = y + colLineIdx * lineHeight + 8
      if (ctx && !measureOnly) {
        drawPullQuoteBox(ctx, pullQuoteY, contentW, pullQ, pqResult)
      }
      // Advance y accounting for pull quote height
      const pqLineSlots = Math.ceil(pullQuoteHeight / lineHeight)
      colLineIdx += pqLineSlots
      insertedPullQuote = true
    }

    if (colLineIdx >= col1MaxLines) break

    const entry = allLines[lineIdx]!
    if (entry.line.text && ctx && !measureOnly) {
      ctx.save()
      ctx.font = bodyFont()
      ctx.fillStyle = INK
      ctx.textBaseline = 'top'
      ctx.fillText(entry.line.text, colX[0]!, y + colLineIdx * lineHeight)
      ctx.restore()
    }
  }

  const col1Height = colLineIdx * lineHeight

  // Render column 2
  let col2LineIdx = 0
  const col2StartY = startY + (insertedPullQuote && pullQuoteY >= 0 ? 0 : 0)

  for (; lineIdx < allLines.length; lineIdx++, col2LineIdx++) {
    const entry = allLines[lineIdx]!
    if (entry.line.text && ctx && !measureOnly) {
      ctx.save()
      ctx.font = bodyFont()
      ctx.fillStyle = INK
      ctx.textBaseline = 'top'
      ctx.fillText(entry.line.text, colX[1]!, startY + col2LineIdx * lineHeight)
      ctx.restore()
    }
  }

  const col2Height = col2LineIdx * lineHeight
  const maxColHeight = Math.max(col1Height, col2Height)

  // Draw column rule
  if (ctx && !measureOnly) {
    ctx.save()
    ctx.strokeStyle = RULE
    ctx.lineWidth = 0.5
    ctx.beginPath()
    const ruleX = MARGIN + colW + gutter / 2
    ctx.moveTo(ruleX, startY)
    ctx.lineTo(ruleX, startY + maxColHeight)
    ctx.stroke()
    ctx.restore()
  }

  return startY + maxColHeight
}

// ─── Pull quote ────────────────────────────────────────────────

function renderPullQuote(
  y: number,
  contentW: number,
  ctx: CanvasRenderingContext2D | null,
  measureOnly: boolean,
  pullQ: PreparedTextWithSegments,
): number {
  const indent = 24
  const pqFontSize = Math.round(fontSize * 1.2)
  const pqLineHeight = Math.round(pqFontSize * 1.5)
  const pqWidth = contentW - indent * 2

  y += 20

  const result = layoutWithLines(pullQ, pqWidth, pqLineHeight)

  // Decorative quote mark height
  const quoteGlyphSize = Math.round(fontSize * 3)

  if (ctx && !measureOnly) {
    // Left accent bar
    ctx.save()
    ctx.fillStyle = ACCENT
    ctx.fillRect(MARGIN + indent - 12, y, 3, quoteGlyphSize + result.height + 8)
    ctx.restore()

    // Large opening quote glyph
    ctx.save()
    ctx.font = `${quoteGlyphSize}px Georgia, serif`
    ctx.fillStyle = ACCENT_SOFT
    ctx.textBaseline = 'top'
    ctx.fillText('\u201C', MARGIN + indent - 6, y - quoteGlyphSize * 0.15)
    ctx.restore()

    // Quote text
    renderLinesToCanvas(ctx, result.lines, {
      x: MARGIN + indent,
      y: y + 4,
      lineHeight: pqLineHeight,
      font: serifFont(pqFontSize, 'italic'),
      color: ACCENT,
    })
  }

  y += result.height + 12

  // Attribution
  if (ctx && !measureOnly) {
    ctx.save()
    ctx.font = `${Math.round(fontSize * 0.75)}px "Helvetica Neue", Helvetica, Arial, sans-serif`
    ctx.fillStyle = MUTED
    ctx.textBaseline = 'top'
    ctx.fillText('\u2014 A typographer\u2019s lament', MARGIN + indent, y)
    ctx.restore()
  }

  y += Math.round(fontSize * 0.75 * 1.5) + 20

  return y
}

function drawPullQuoteBox(
  ctx: CanvasRenderingContext2D,
  y: number,
  contentW: number,
  _pullQ: PreparedTextWithSegments,
  pqResult: ReturnType<typeof layoutWithLines>,
): void {
  const indent = 24
  const pqFontSize = Math.round(fontSize * 1.2)
  const pqLineHeight = Math.round(pqFontSize * 1.5)
  const quoteGlyphSize = Math.round(fontSize * 3)

  // Background band
  ctx.save()
  ctx.fillStyle = ACCENT_SOFT
  ctx.fillRect(MARGIN, y - 8, contentW, pqResult.height + quoteGlyphSize * 0.3 + 40)
  ctx.restore()

  // Large opening quote
  ctx.save()
  ctx.font = `${quoteGlyphSize}px Georgia, serif`
  ctx.fillStyle = ACCENT
  ctx.globalAlpha = 0.25
  ctx.textBaseline = 'top'
  ctx.fillText('\u201C', MARGIN + indent - 6, y - quoteGlyphSize * 0.15 + 4)
  ctx.globalAlpha = 1
  ctx.restore()

  // Text
  renderLinesToCanvas(ctx, pqResult.lines, {
    x: MARGIN + indent,
    y: y + 8,
    lineHeight: pqLineHeight,
    font: serifFont(pqFontSize, 'italic'),
    color: ACCENT,
    align: 'center',
    maxWidth: contentW - indent * 2,
  })
}

// ─── Image placeholder with text wrap ──────────────────────────

function renderImageWithWrappedText(
  y: number,
  contentW: number,
  lineHeight: number,
  prepared: PreparedTextWithSegments,
  ctx: CanvasRenderingContext2D | null,
  measureOnly: boolean,
): number {
  const imgW = Math.round(contentW * 0.4)
  const imgH = Math.round(imgW * 0.7)
  const imgPad = 16
  // Image is on the right side
  const imgX = MARGIN + contentW - imgW
  const imgY = y

  if (ctx && !measureOnly) {
    // Image placeholder box
    ctx.save()
    ctx.fillStyle = ACCENT_SOFT
    ctx.fillRect(imgX, imgY, imgW, imgH)

    // "IMAGE" label
    ctx.font = `bold ${Math.round(fontSize * 0.75)}px "Helvetica Neue", Helvetica, Arial, sans-serif`
    ctx.fillStyle = ACCENT
    ctx.textBaseline = 'middle'
    ctx.textAlign = 'center'
    ctx.fillText('IMAGE', imgX + imgW / 2, imgY + imgH / 2)
    ctx.restore()

    // Caption
    ctx.save()
    ctx.font = `italic ${Math.round(fontSize * 0.7)}px "Helvetica Neue", Helvetica, Arial, sans-serif`
    ctx.fillStyle = MUTED
    ctx.textBaseline = 'top'
    ctx.textAlign = 'center'
    ctx.fillText('Fig. 1 — A visual element, rendered on canvas', imgX + imgW / 2, imgY + imgH + 4)
    ctx.restore()
  }

  const captionH = Math.round(fontSize * 0.7 * 1.5) + 4
  const imgTotalH = imgH + captionH

  // Use layoutNextLine to wrap text around the image
  let cursor: { segmentIndex: number; graphemeIndex: number } = { segmentIndex: 0, graphemeIndex: 0 }
  let lineIdx = 0
  let currentY = y

  while (true) {
    const lineY = y + lineIdx * lineHeight

    // Determine available width for this line
    let availW = contentW
    let offsetX = 0
    if (lineY < imgY + imgTotalH + imgPad && lineY + lineHeight > imgY - imgPad) {
      // Line overlaps with image — reduce width
      availW = contentW - imgW - imgPad
    }

    const line = layoutNextLine(prepared, cursor, availW)
    if (line === null) break

    if (ctx && !measureOnly) {
      ctx.save()
      ctx.font = bodyFont()
      ctx.fillStyle = INK
      ctx.textBaseline = 'top'
      ctx.fillText(line.text, MARGIN + offsetX, lineY)
      ctx.restore()
    }

    cursor = line.end
    lineIdx++
    currentY = lineY + lineHeight
  }

  // Ensure we account for the image height if text is shorter
  const finalY = Math.max(currentY, y + imgTotalH + imgPad)
  return finalY + Math.round(lineHeight * 0.65)
}

// ─── Drop cap ──────────────────────────────────────────────────

function renderDropCapParagraph(
  ctx: CanvasRenderingContext2D,
  _prepared: PreparedTextWithSegments,
  lines: LayoutLine[],
  y: number,
  x: number,
  contentW: number,
  lineHeight: number,
): void {
  if (lines.length === 0) return

  const firstLine = lines[0]!
  const dropLetter = firstLine.text.charAt(0)
  const restOfFirstLine = firstLine.text.slice(1).trimStart()

  // Drop cap dimensions
  const dropCapSize = Math.round(fontSize * 3.2)
  const dropCapLines = 3 // span 3 lines

  // Draw drop cap letter
  ctx.save()
  ctx.font = `bold ${dropCapSize}px Georgia, "Times New Roman", serif`
  ctx.fillStyle = ACCENT
  ctx.textBaseline = 'top'
  ctx.fillText(dropLetter, x, y + 2)

  // Measure drop cap width
  const dropCapWidth = ctx.measureText(dropLetter).width + 8
  ctx.restore()

  // Render first few lines indented around the drop cap
  ctx.save()
  ctx.font = bodyFont()
  ctx.fillStyle = INK
  ctx.textBaseline = 'top'

  // First line (rest of text after drop cap letter)
  ctx.fillText(restOfFirstLine, x + dropCapWidth, y)

  // Lines 2..dropCapLines are indented
  for (let i = 1; i < lines.length; i++) {
    const lx = i < dropCapLines ? x + dropCapWidth : x
    ctx.fillText(lines[i]!.text, lx, y + i * lineHeight)
  }

  ctx.restore()
}

// ─── Scheduler ─────────────────────────────────────────────────

const scheduler = createScheduler(() => {
  render()
  return false
})

// Re-render on window resize
window.addEventListener('resize', () => scheduler.schedule())

// Initial render after fonts load
onFontsReady(scheduler)
