import {
  prepareWithSegments,
  layoutWithLines,
  type PreparedTextWithSegments,
  type LayoutLine,
} from '../../shared/canvas-text.ts'
import { createScheduler, onFontsReady } from '../../shared/scheduler.ts'
import { createStats, createFpsCounter } from '../../shared/stats.ts'

// ── Paragraph data ─────────────────────────────────────────────

const paragraphs = [
  { text: 'The art of typography is the art of arranging type to make language visible. Every letter carries the weight of centuries of design.', color: '#e8d5c4' },
  { text: '文字は人類の最も偉大な発明である。言葉を時間と空間を超えて伝えることができる。', color: '#c4d5e8' },
  { text: 'الخط العربي هو فن وعلم، يجمع بين الجمال والدقة في آن واحد.', color: '#d5e8c4' },
  { text: '타이포그래피는 단순한 글자 배열이 아니라, 생각을 시각적으로 표현하는 예술이다.', color: '#e8c4d5' },
  { text: 'La typographie est l\'art de donner forme aux mots. Chaque espace, chaque courbe raconte une histoire.', color: '#d5c4e8' },
  { text: 'Шрифт — это голос текста. Каждая буква говорит не только о смысле, но и о настроении.', color: '#c4e8d5' },
]

// ── Constants ──────────────────────────────────────────────────

const FONT = '16px "Helvetica Neue", Helvetica, Arial, sans-serif'
const LINE_HEIGHT = 24
const SPRING = 0.03
const DAMPING = 0.85
const MOUSE_RADIUS = 150
const MOUSE_FORCE = 8000
const MOUSE_FORCE_CAP = 20
const WIDTH_AMPLITUDE = 30
const WIDTH_FREQUENCY = 0.5

// ── Types ──────────────────────────────────────────────────────

type LineState = {
  text: string
  width: number
  homeX: number
  homeY: number
  x: number
  y: number
  vx: number
  vy: number
}

type ParagraphState = {
  prepared: PreparedTextWithSegments
  homeX: number
  homeY: number
  currentX: number
  currentY: number
  baseWidth: number
  widthPhase: number
  color: string
  opacity: number
  lines: LineState[]
}

// ── Canvas setup ───────────────────────────────────────────────

const canvas = document.getElementById('canvas') as HTMLCanvasElement
const ctx = canvas.getContext('2d')!

let canvasW = 0
let canvasH = 0
let dpi = window.devicePixelRatio || 1

function resizeCanvas(): void {
  dpi = window.devicePixelRatio || 1
  canvasW = window.innerWidth
  canvasH = window.innerHeight
  canvas.width = canvasW * dpi
  canvas.height = canvasH * dpi
  canvas.style.width = canvasW + 'px'
  canvas.style.height = canvasH + 'px'
}

// ── Mouse tracking ─────────────────────────────────────────────

let mouseX = -9999
let mouseY = -9999

window.addEventListener('mousemove', (e) => {
  mouseX = e.clientX
  mouseY = e.clientY
})

window.addEventListener('mouseleave', () => {
  mouseX = -9999
  mouseY = -9999
})

// Touch support
window.addEventListener('touchmove', (e) => {
  const t = e.touches[0]
  if (t) { mouseX = t.clientX; mouseY = t.clientY }
}, { passive: true })

window.addEventListener('touchend', () => {
  mouseX = -9999
  mouseY = -9999
})

// ── Stats overlay (dark theme) ─────────────────────────────────

const statsMount = document.getElementById('stats-mount')!

const fps = createFpsCounter()
const stats = createStats(['Words', 'Layouts/sec', 'Avg layout'])

// Style metric pills for dark background
function styleDarkMetrics(): void {
  const metrics = statsMount.querySelectorAll('.metric')
  metrics.forEach((el) => {
    const m = el as HTMLElement
    m.style.background = 'rgba(255,255,255,0.12)'
    m.style.color = 'rgba(255,255,255,0.7)'
  })
  const values = statsMount.querySelectorAll('.metric-value')
  values.forEach((el) => {
    (el as HTMLElement).style.color = 'rgba(255,255,255,0.95)'
  })
}

statsMount.appendChild(fps.element)
statsMount.appendChild(stats.element)
styleDarkMetrics()

// ── Word count ─────────────────────────────────────────────────

const totalWords = paragraphs.reduce((sum, p) => {
  return sum + p.text.split(/\s+/).filter(Boolean).length
}, 0)

// ── Layout tracking ────────────────────────────────────────────

let layoutCallCount = 0
let layoutTotalTimeUs = 0
let layoutCountForAvg = 0
let lastLayoutStatTime = 0

// ── Paragraph state initialization ─────────────────────────────

let states: ParagraphState[] = []

function computeBaseWidth(): number {
  const minDim = Math.min(canvasW, canvasH)
  return Math.max(200, Math.min(350, minDim * 0.3))
}

function distributeParagraphs(): void {
  const baseWidth = computeBaseWidth()
  const cols = canvasW > 900 ? 3 : 2
  const rows = Math.ceil(paragraphs.length / cols)

  const marginX = baseWidth * 0.3
  const marginY = 60
  const totalGridW = cols * baseWidth + (cols - 1) * marginX
  const startX = (canvasW - totalGridW) / 2

  // Estimate row height
  const rowH = (canvasH - marginY * 2) / rows

  for (let i = 0; i < paragraphs.length; i++) {
    const col = i % cols
    const row = Math.floor(i / cols)

    const hx = startX + col * (baseWidth + marginX)
    const hy = marginY + row * rowH + rowH * 0.2

    if (states[i]) {
      states[i].homeX = hx
      states[i].homeY = hy
      states[i].baseWidth = baseWidth
    } else {
      states[i] = {
        prepared: prepareWithSegments(paragraphs[i]!.text, FONT),
        homeX: hx,
        homeY: hy,
        currentX: hx,
        currentY: hy,
        baseWidth: baseWidth,
        widthPhase: (i / paragraphs.length) * Math.PI * 2,
        color: paragraphs[i]!.color,
        opacity: 0,
        lines: [],
      }
    }
  }
}

// ── Rendering ──────────────────────────────────────────────────

function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const v = parseInt(hex.slice(1), 16)
  return { r: (v >> 16) & 0xff, g: (v >> 8) & 0xff, b: v & 0xff }
}

function drawBackground(): void {
  // Subtle radial gradient from center
  const grd = ctx.createRadialGradient(
    canvasW * 0.5 * dpi, canvasH * 0.4 * dpi, 0,
    canvasW * 0.5 * dpi, canvasH * 0.4 * dpi, canvasW * 0.7 * dpi,
  )
  grd.addColorStop(0, '#2a2420')
  grd.addColorStop(1, '#1a1714')
  ctx.fillStyle = grd
  ctx.fillRect(0, 0, canvas.width, canvas.height)
}

function render(now: DOMHighResTimeStamp): void {
  fps.tick(now)

  const timeSec = now / 1000

  // Reset canvas transform and clear
  ctx.setTransform(dpi, 0, 0, dpi, 0, 0)
  drawBackground()

  ctx.font = FONT
  ctx.textBaseline = 'top'

  for (const state of states) {
    // Fade in
    if (state.opacity < 1) {
      state.opacity = Math.min(1, state.opacity + 0.01)
    }

    // Width breathing
    const currentWidth = state.baseWidth + WIDTH_AMPLITUDE * Math.sin(timeSec * WIDTH_FREQUENCY * Math.PI * 2 + state.widthPhase)

    // Relayout every frame
    const t0 = performance.now()
    const result = layoutWithLines(state.prepared, currentWidth, LINE_HEIGHT)
    const elapsed = performance.now() - t0
    layoutCallCount++
    layoutTotalTimeUs += elapsed * 1000
    layoutCountForAvg++

    // Update lines array
    const newLines = result.lines
    const prevLines = state.lines

    // Reuse existing line states where possible, update text/width/home positions
    const updatedLines: LineState[] = new Array(newLines.length)
    for (let i = 0; i < newLines.length; i++) {
      const nl = newLines[i]!
      const homeX = state.homeX
      const homeY = state.homeY + i * LINE_HEIGHT

      if (i < prevLines.length) {
        // Reuse existing physics state
        const pl = prevLines[i]!
        pl.text = nl.text
        pl.width = nl.width
        pl.homeX = homeX
        pl.homeY = homeY
        updatedLines[i] = pl
      } else {
        // New line — start at home position
        updatedLines[i] = {
          text: nl.text,
          width: nl.width,
          homeX: homeX,
          homeY: homeY,
          x: homeX,
          y: homeY,
          vx: 0,
          vy: 0,
        }
      }
    }
    state.lines = updatedLines

    // Physics + render for each line
    const rgb = hexToRgb(state.color)

    for (const line of state.lines) {
      // Mouse repulsion
      const lineCenterX = line.x + line.width * 0.5
      const lineCenterY = line.y + LINE_HEIGHT * 0.5
      const dx = lineCenterX - mouseX
      const dy = lineCenterY - mouseY
      const distSq = dx * dx + dy * dy
      const dist = Math.sqrt(distSq)

      if (dist < MOUSE_RADIUS && dist > 1) {
        const force = Math.min(MOUSE_FORCE_CAP, MOUSE_FORCE / distSq)
        line.vx += (dx / dist) * force
        line.vy += (dy / dist) * force
      }

      // Spring back to home
      line.vx += (line.homeX - line.x) * SPRING
      line.vy += (line.homeY - line.y) * SPRING

      // Damping
      line.vx *= DAMPING
      line.vy *= DAMPING

      // Integrate
      line.x += line.vx
      line.y += line.vy

      // Alpha based on displacement from home
      const dispX = line.x - line.homeX
      const dispY = line.y - line.homeY
      const displacement = Math.sqrt(dispX * dispX + dispY * dispY)
      const lineAlpha = state.opacity * Math.max(0.3, 1 - displacement / 200)

      ctx.fillStyle = `rgba(${rgb.r},${rgb.g},${rgb.b},${lineAlpha.toFixed(3)})`
      ctx.fillText(line.text, line.x, line.y)
    }
  }

  // Update layout stats once per second
  if (now - lastLayoutStatTime > 1000) {
    const avgUs = layoutCountForAvg > 0 ? layoutTotalTimeUs / layoutCountForAvg : 0
    stats.update({
      'Words': totalWords,
      'Layouts/sec': layoutCallCount,
      'Avg layout': avgUs < 1000 ? `${avgUs.toFixed(0)}µs` : `${(avgUs / 1000).toFixed(2)}ms`,
    })
    layoutCallCount = 0
    layoutTotalTimeUs = 0
    layoutCountForAvg = 0
    lastLayoutStatTime = now
  }
}

// ── Init ───────────────────────────────────────────────────────

resizeCanvas()
distributeParagraphs()

const scheduler = createScheduler(render)

window.addEventListener('resize', () => {
  resizeCanvas()
  distributeParagraphs()
})

onFontsReady(scheduler)
scheduler.start()
