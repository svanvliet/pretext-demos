import { prepare, layout } from '../../shared/layout-utils.ts'
import { createScheduler, onFontsReady } from '../../shared/scheduler.ts'
import { createStats } from '../../shared/stats.ts'

// ── Constants ──────────────────────────────────────────────────
const FONT = '15px "Helvetica Neue", Helvetica, Arial, sans-serif'
const LINE_HEIGHT = 22
const PADDING = 12
const PADDING_Y = PADDING * 2
const BORDER = 1

// ── Sample content ─────────────────────────────────────────────
const NARROW_TEXT = `An old silent pond
A frog jumps into the pond—
Splash! Silence again.`

const WIDE_TEXT = `function fibonacci(n: number): number {
\tif (n <= 1) return n
\treturn fibonacci(n - 1) + fibonacci(n - 2)
}

// Try it:
for (let i = 0; i < 10; i++) {
\tconsole.log(\`fib(\${i}) = \${fibonacci(i)}\`)
}`

const FULL_TEXT = `Hello, world! 🌍 This textarea auto-grows as you type.

日本語テキスト：吾輩は猫である。名前はまだ無い。
中文测试：天地玄黄，宇宙洪荒。日月盈昃，辰宿列张。

النص العربي: هذا نص تجريبي للتحقق من دعم النصوص ثنائية الاتجاه.

Héllo wörld! Ñoño, naïve, résumé — diacritics are everywhere.
Emoji test: 👨‍👩‍👧‍👦 🏳️‍🌈 🎵✨🤖💡

\tTab-indented line (pre-wrap preserves tabs)
\t\tDouble-indented line

Soft wrapping works across all these scripts because Pretext measures each glyph precisely.`

// ── Rolling stats tracker ──────────────────────────────────────
class RollingStats {
  private times: number[] = []
  private window = 60

  push(ms: number): void {
    this.times.push(ms)
    if (this.times.length > this.window) this.times.shift()
  }

  get avg(): number {
    if (this.times.length === 0) return 0
    return this.times.reduce((a, b) => a + b, 0) / this.times.length
  }

  get perSec(): number {
    if (this.times.length < 2) return 0
    const span = this.times.reduce((a, b) => a + b, 0)
    if (span === 0) return 0
    return (this.times.length / span) * 1000
  }
}

// ── Per-textarea state ─────────────────────────────────────────
interface TextareaEntry {
  textarea: HTMLTextAreaElement
  metricsEl: HTMLElement
  getContentWidth: () => number
  dirty: boolean
}

// ── Main ───────────────────────────────────────────────────────
const stats = createStats(['Measurements/sec', 'Avg time'])
document.getElementById('stats-mount')!.appendChild(stats.element)

const rolling = new RollingStats()
const entries: TextareaEntry[] = []

function setupEntry(
  id: string,
  metricsId: string,
  defaultText: string,
  getContentWidth: () => number,
): TextareaEntry {
  const textarea = document.getElementById(id) as HTMLTextAreaElement
  const metricsEl = document.getElementById(metricsId)!
  textarea.value = defaultText

  const entry: TextareaEntry = { textarea, metricsEl, getContentWidth, dirty: true }

  textarea.addEventListener('input', () => {
    entry.dirty = true
    scheduler.schedule()
  })

  return entry
}

// Narrow: fixed 300px panel, contentWidth = 300 - padding - border
const narrow = setupEntry('narrow', 'narrow-metrics', NARROW_TEXT, () => {
  return 300 - PADDING * 2 - BORDER * 2
})

// Wide: max-width 500px, but can be narrower
const wide = setupEntry('wide', 'wide-metrics', WIDE_TEXT, () => {
  const rect = wide.textarea.getBoundingClientRect()
  return rect.width - PADDING * 2 - BORDER * 2
})

// Full: responsive width
const full = setupEntry('full', 'full-metrics', FULL_TEXT, () => {
  const rect = full.textarea.getBoundingClientRect()
  return rect.width - PADDING * 2 - BORDER * 2
})

entries.push(narrow, wide, full)

// ── Render ─────────────────────────────────────────────────────
function render(_now: DOMHighResTimeStamp): void {
  for (const entry of entries) {
    if (!entry.dirty) continue
    entry.dirty = false
    measureAndResize(entry)
  }

  stats.update({
    'Measurements/sec': rolling.perSec > 0 ? Math.round(rolling.perSec).toLocaleString() : '—',
    'Avg time': rolling.avg > 0 ? `${rolling.avg.toFixed(3)}ms` : '—',
  })
}

function measureAndResize(entry: TextareaEntry): void {
  const { textarea, metricsEl, getContentWidth } = entry
  const contentWidth = getContentWidth()
  if (contentWidth <= 0) return

  const t0 = performance.now()
  const prepared = prepare(textarea.value, FONT, { whiteSpace: 'pre-wrap' })
  const result = layout(prepared, contentWidth, LINE_HEIGHT)
  const elapsed = performance.now() - t0
  rolling.push(elapsed)

  const predictedHeight = Math.max(result.height, LINE_HEIGHT)
  const totalHeight = predictedHeight + PADDING_Y

  textarea.style.height = totalHeight + 'px'

  // Force layout, then read actual scrollHeight
  const actual = textarea.scrollHeight
  const delta = Math.round(totalHeight - actual)
  const absDelta = Math.abs(delta)

  const deltaClass = absDelta === 0 ? 'delta-ok' : absDelta <= 1 ? 'delta-warn' : 'delta-bad'
  const deltaSign = delta > 0 ? '+' : delta < 0 ? '−' : '±'

  metricsEl.innerHTML =
    `<span>Predicted: ${Math.round(predictedHeight)}px</span>` +
    `<span>Actual: ${actual - PADDING_Y}px</span>` +
    `<span class="${deltaClass}">Delta: ${deltaSign}${absDelta}px</span>` +
    `<span>Lines: ${result.lineCount}</span>`
}

const scheduler = createScheduler(render)

// Handle window resize for full-width textarea
window.addEventListener('resize', () => {
  for (const entry of entries) entry.dirty = true
  scheduler.schedule()
})

// ── Boot ───────────────────────────────────────────────────────
onFontsReady(scheduler)
