import { createScheduler, onFontsReady } from '../../shared/scheduler.ts'
import { createSelect, createSlider, createToolbar, createSeparator } from '../../shared/controls.ts'
import { createStats, createFpsCounter } from '../../shared/stats.ts'
import { prepareWithSegments, layoutNextLine, type PreparedTextWithSegments } from '../../shared/canvas-text.ts'

// ── Sample text ──────────────────────────────────────────────

const SAMPLE_TEXT =
  `Language is the most extraordinary invention that never had an inventor. It emerged slowly, across countless generations, shaped by the needs of people who wanted to share what they saw, felt, and imagined. No committee designed it; no single mind conceived its rules. It simply grew, the way a river carves a valley — not by intention, but by persistent flow.

Consider what happens when you read these words. Marks on a surface — nothing more than dark shapes against light — become sounds in your mind, and those sounds become meaning. You do not consciously decode each letter or parse each clause. The process is so deeply automatic that you cannot easily stop it. Try looking at a word without reading it. You will find it nearly impossible. Your brain has been so thoroughly trained by years of practice that it converts symbols to thought as reflexively as your lungs convert air to breath.

This effortless quality masks staggering complexity. Every sentence you understand is an act of reconstruction. The speaker or writer has taken a thought — a shimmering, multidimensional thing — and compressed it into a linear string of sounds or marks. You, the receiver, must decompress that string back into something resembling the original thought. The miracle is that it works at all. The further miracle is that it works so well, so often, across such vast distances of time and culture.

Writing changed everything. Before writing, knowledge lived only in living minds. When a person died, everything they knew that had not been spoken aloud to someone else vanished with them. Writing created a kind of external memory, a way of storing thought outside the fragile vessel of the human body. A clay tablet inscribed in Mesopotamia five thousand years ago can still speak to us today, long after the hand that pressed the stylus into wet earth turned to dust.

Yet writing is not speech frozen in place. It is a different medium with its own strengths and constraints. Speech is ephemeral, contextual, rich with tone and gesture. Writing is permanent, portable, and stripped of those cues. Writers must compensate by being more explicit, more careful with structure, more attentive to the reader who cannot ask for clarification. The best prose anticipates the reader's confusion and resolves it before it fully forms.

Typography and layout extend this care into the visual realm. The shape of a paragraph, the weight of a heading, the rhythm of line breaks — these are not mere decoration. They are part of the message. A wall of unbroken text intimidates; generous whitespace invites. A well-chosen typeface can make the same words feel authoritative or playful, ancient or modern. Designers have long understood that how text looks affects how it reads.

Digital screens have multiplied both the possibilities and the challenges. Text now flows into containers of every conceivable size, from watch faces to wall-mounted displays. It responds to user preferences, adapts to network conditions, and reshapes itself when a device rotates. The fixed page of the printed book has given way to a fluid, living surface where layout must be computed on the fly.

This is why text layout engines matter. Behind every paragraph you read on screen, an algorithm is quietly deciding where to break each line, how to handle hyphenation, and what to do when a word is too long for its container. These decisions happen millions of times a day, on billions of devices, usually in less time than it takes a hummingbird to beat its wings. We notice only when something goes wrong — an orphaned word, a jagged right edge, a line that feels too loose or too tight. Good typography, like good infrastructure, is invisible when it works.`

// ── Shape functions ──────────────────────────────────────────
// Each returns the half-width of the shape at vertical offset y
// from the shape center. Returns 0 if y is outside the shape.

type ShapeFn = (y: number, size: number) => number

const shapes: Record<string, ShapeFn> = {
  Circle: (y, r) => {
    const d = r * r - y * y
    return d > 0 ? Math.sqrt(d) : 0
  },

  Heart: (y, size) => {
    // Parametric heart sampled at this y-level
    const s = size * 0.5
    // Normalize y: top of heart is at -s, bottom at s*1.2
    const ny = -y / s // flip y (heart opens upward in math coords)
    if (ny < -1.2 || ny > 1.0) return 0
    // Use the implicit heart equation: (x² + y² - 1)³ - x²y³ = 0
    // Solve for x at given y by sampling
    let maxX = 0
    for (let x = 0; x <= 2; x += 0.01) {
      const val = (x * x + ny * ny - 1)
      const lhs = val * val * val - x * x * ny * ny * ny
      if (lhs <= 0) maxX = x
    }
    return maxX * s
  },

  Diamond: (y, size) => {
    const absY = Math.abs(y)
    if (absY >= size) return 0
    return size - absY
  },

  Star: (y, size) => {
    // 5-pointed star: compute the outer boundary at each y
    const outerR = size
    const innerR = size * 0.4
    const points = 5

    // Sample the star boundary and find the max x at this y
    let maxX = 0
    const steps = 200
    for (let i = 0; i <= steps; i++) {
      const angle = (i / steps) * Math.PI * 2 - Math.PI / 2
      // Alternate between outer and inner radius
      const frac = (i / steps) * points * 2
      const idx = Math.floor(frac) % 2
      const t = frac - Math.floor(frac)
      const r0 = idx === 0 ? outerR : innerR
      const r1 = idx === 0 ? innerR : outerR
      const r = r0 + (r1 - r0) * t
      const px = Math.cos(angle) * r
      const py = Math.sin(angle) * r
      if (Math.abs(py - y) < size / 30 && px > 0) {
        maxX = Math.max(maxX, px)
      }
    }

    // Mirror: also check with negative x
    for (let i = 0; i <= steps; i++) {
      const angle = (i / steps) * Math.PI * 2 - Math.PI / 2
      const frac = (i / steps) * points * 2
      const idx = Math.floor(frac) % 2
      const t = frac - Math.floor(frac)
      const r0 = idx === 0 ? outerR : innerR
      const r1 = idx === 0 ? innerR : outerR
      const r = r0 + (r1 - r0) * t
      const py = Math.sin(angle) * r
      if (Math.abs(py - y) < size / 30) {
        const px = Math.abs(Math.cos(angle) * r)
        maxX = Math.max(maxX, px)
      }
    }

    return maxX
  },
}

// ── Constants ────────────────────────────────────────────────

const FONT = '16px Georgia'
const LINE_HEIGHT = 26
const MARGIN = 32
const SHAPE_PADDING = 12
const BG_COLOR = '#fffdf8'
const TEXT_COLOR = '#1e1a18'
const ACCENT = '#955f3b'
const ACCENT_FILL = 'rgba(149, 95, 59, 0.12)'

// ── State ────────────────────────────────────────────────────

let shapeType = 'Circle'
let shapeSize = 100
let shapeCx = 300
let shapeCy = 260
let dragging = false
let dragOffsetX = 0
let dragOffsetY = 0

// ── DOM ──────────────────────────────────────────────────────

const canvas = document.getElementById('canvas') as HTMLCanvasElement
const ctx = canvas.getContext('2d')!

let canvasW = 0
let canvasH = 0
let contentW = 0
let dpr = 1

function resizeCanvas(): void {
  const wrap = canvas.parentElement!
  const rect = wrap.getBoundingClientRect()
  dpr = devicePixelRatio || 1
  canvasW = rect.width
  canvasH = Math.max(700, Math.round(canvasW * 1.1))
  canvas.width = Math.round(canvasW * dpr)
  canvas.height = Math.round(canvasH * dpr)
  canvas.style.height = `${canvasH}px`
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  contentW = canvasW - MARGIN * 2
}

// ── Prepare text ─────────────────────────────────────────────

let prepared: PreparedTextWithSegments

function initText(): void {
  prepared = prepareWithSegments(SAMPLE_TEXT, FONT)
}

// ── Shape path generation ────────────────────────────────────

function buildShapePath(cx: number, cy: number, type: string, size: number): Path2D {
  const fn = shapes[type]!
  const path = new Path2D()
  const steps = 120
  let first = true

  // Trace from top to bottom on the right side, then back up the left
  const rightPoints: [number, number][] = []
  const leftPoints: [number, number][] = []

  for (let i = 0; i <= steps; i++) {
    const y = -size * 1.3 + (i / steps) * size * 2.6
    const hw = fn(y, size)
    if (hw > 0.5) {
      rightPoints.push([cx + hw, cy + y])
      leftPoints.unshift([cx - hw, cy + y])
    }
  }

  const all = [...rightPoints, ...leftPoints]
  if (all.length < 3) return path

  for (const [x, y] of all) {
    if (first) { path.moveTo(x, y); first = false }
    else path.lineTo(x, y)
  }
  path.closePath()
  return path
}

// ── Render ───────────────────────────────────────────────────

function render(now: DOMHighResTimeStamp): boolean | void {
  const t0 = performance.now()

  ctx.clearRect(0, 0, canvasW, canvasH)
  ctx.fillStyle = BG_COLOR
  ctx.fillRect(0, 0, canvasW, canvasH)

  // Text layout with shape avoidance
  ctx.save()
  ctx.font = FONT
  ctx.fillStyle = TEXT_COLOR
  ctx.textBaseline = 'top'

  const shapeFn = shapes[shapeType]!
  let cursor = { segmentIndex: 0, graphemeIndex: 0 }
  let lineIndex = 0
  const maxLines = 500

  while (lineIndex < maxLines) {
    const lineY = MARGIN + lineIndex * LINE_HEIGHT
    if (lineY > canvasH - MARGIN) break

    // Determine shape intersection at this line's y-band
    const lineMidY = lineY + LINE_HEIGHT / 2
    const relY = lineMidY - shapeCy

    // Sample shape half-width at the top, middle, and bottom of the line
    const relTop = lineY - shapeCy
    const relBot = lineY + LINE_HEIGHT - shapeCy
    const hw = Math.max(
      shapeFn(relTop, shapeSize),
      shapeFn(relY, shapeSize),
      shapeFn(relBot, shapeSize),
    )

    let lineX = MARGIN
    let lineWidth = contentW

    if (hw > 0) {
      const shapeLeft = shapeCx - hw - SHAPE_PADDING
      const shapeRight = shapeCx + hw + SHAPE_PADDING
      const contentLeft = MARGIN
      const contentRight = MARGIN + contentW

      // Space available on each side
      const leftSpace = Math.max(0, shapeLeft - contentLeft)
      const rightSpace = Math.max(0, contentRight - shapeRight)

      if (leftSpace <= 0 && rightSpace <= 0) {
        // Shape covers the entire line — skip it
        lineIndex++
        continue
      }

      // Use the wider side
      if (leftSpace >= rightSpace) {
        lineWidth = leftSpace
        lineX = contentLeft
      } else {
        lineWidth = rightSpace
        lineX = shapeRight
      }
    }

    if (lineWidth < 30) {
      // Too narrow to lay out text — skip line
      lineIndex++
      continue
    }

    const line = layoutNextLine(prepared, cursor, lineWidth)
    if (line === null) break

    ctx.fillText(line.text, lineX, lineY)
    cursor = line.end
    lineIndex++
  }

  ctx.restore()

  // Draw shape
  const shapePath = buildShapePath(shapeCx, shapeCy, shapeType, shapeSize)
  ctx.fillStyle = ACCENT_FILL
  ctx.fill(shapePath)
  ctx.strokeStyle = ACCENT
  ctx.lineWidth = 2
  ctx.stroke(shapePath)

  const elapsed = performance.now() - t0

  // Stats
  fps.tick(now)
  stats.update({
    Lines: lineIndex,
    'Reflow': `${elapsed.toFixed(1)}ms`,
  })

  // Keep animating while dragging
  if (dragging) return true
}

// ── Controls ─────────────────────────────────────────────────

const shapeSelect = createSelect({
  label: 'Shape',
  choices: Object.keys(shapes),
  value: shapeType,
  onChange(v) {
    shapeType = v
    scheduler.schedule()
  },
})

const sizeSlider = createSlider({
  label: 'Size',
  min: 60,
  max: 200,
  value: shapeSize,
  onChange(v) {
    shapeSize = v
    scheduler.schedule()
  },
})

const toolbar = createToolbar(
  shapeSelect.element,
  createSeparator(),
  sizeSlider.element,
)

const stats = createStats(['Lines', 'Reflow'])
const fps = createFpsCounter()
stats.element.appendChild(fps.element)

document.getElementById('toolbar-mount')!.appendChild(toolbar)
document.getElementById('stats-mount')!.appendChild(stats.element)

// ── Scheduler ────────────────────────────────────────────────

const scheduler = createScheduler(render)

// ── Pointer interaction ──────────────────────────────────────

function pointerToCanvas(e: PointerEvent): { x: number; y: number } {
  const rect = canvas.getBoundingClientRect()
  return {
    x: e.clientX - rect.left,
    y: e.clientY - rect.top,
  }
}

function isInsideShape(px: number, py: number): boolean {
  const dx = px - shapeCx
  const dy = py - shapeCy
  const fn = shapes[shapeType]!
  // Check if point is inside the shape by testing if |dx| < halfWidth at dy
  const hw = fn(dy, shapeSize)
  return hw > 0 && Math.abs(dx) <= hw
}

canvas.addEventListener('pointerdown', (e) => {
  const p = pointerToCanvas(e)
  if (isInsideShape(p.x, p.y)) {
    dragging = true
    dragOffsetX = shapeCx - p.x
    dragOffsetY = shapeCy - p.y
    canvas.classList.add('dragging')
    canvas.setPointerCapture(e.pointerId)
    scheduler.start()
  }
})

canvas.addEventListener('pointermove', (e) => {
  if (!dragging) {
    // Show grab cursor when hovering over the shape
    const p = pointerToCanvas(e)
    canvas.style.cursor = isInsideShape(p.x, p.y) ? 'grab' : 'default'
    return
  }
  const p = pointerToCanvas(e)
  shapeCx = p.x + dragOffsetX
  shapeCy = p.y + dragOffsetY
})

canvas.addEventListener('pointerup', () => {
  if (dragging) {
    dragging = false
    canvas.classList.remove('dragging')
    scheduler.stop()
    scheduler.schedule()
  }
})

// ── Resize ───────────────────────────────────────────────────

const ro = new ResizeObserver(() => {
  resizeCanvas()
  scheduler.schedule()
})
ro.observe(canvas.parentElement!)

// ── Init ─────────────────────────────────────────────────────

resizeCanvas()
initText()
onFontsReady(scheduler)
