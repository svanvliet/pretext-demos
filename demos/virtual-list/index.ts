import { prepare, layout, type PreparedText } from '../../shared/layout-utils.ts'
import { batchMeasureHeights } from '../../shared/layout-utils.ts'
import { createVirtualScroller, type VirtualScroller, type VirtualItem } from '../../shared/virtual-scroll.ts'
import { createSlider, createButton, createToolbar, createSeparator } from '../../shared/controls.ts'
import { createStats } from '../../shared/stats.ts'

// ── Constants ──────────────────────────────────────────────────
const ITEM_COUNT = 10_000
const FONT = '15px "Helvetica Neue", Helvetica, Arial, sans-serif'
const LINE_HEIGHT = 1.5 * 15 // 15px font × 1.5
const ITEM_PADDING = 32 // 16px top + 16px bottom
const BORDER = 1 // border-bottom

// ── Sample text pool ───────────────────────────────────────────
const SHORT_TEXTS = [
  'The quick brown fox jumps over the lazy dog.',
  'Pack my box with five dozen liquor jugs.',
  'How vexingly quick daft zebras jump!',
  'Sphinx of black quartz, judge my vow.',
  'Two driven jocks help fax my big quiz.',
  'The five boxing wizards jump quickly.',
  'Jackdaws love my big sphinx of quartz.',
  'Fix problem quickly with galvanized jets.',
  'Quick wafting zephyrs vex bold Jim.',
  'Waltz, bad nymph, for quick jigs vex.',
]

const MEDIUM_TEXTS = [
  'In the middle of difficulty lies opportunity. The only way to do great work is to love what you do. Stay hungry, stay foolish.',
  'Not everything that is faced can be changed, but nothing can be changed until it is faced. The truth will set you free, but first it will make you miserable.',
  'We are what we repeatedly do. Excellence, then, is not an act, but a habit. The unexamined life is not worth living — know thyself.',
  'To be yourself in a world that is constantly trying to make you something else is the greatest accomplishment. Conformity is the jailer of freedom.',
  'The best time to plant a tree was twenty years ago. The second best time is now. Fortune favors the bold, and patience rewards the wise.',
  'Do not go where the path may lead; go instead where there is no path and leave a trail. Blaze your own way through the wilderness.',
  'Life is what happens when you are busy making other plans. The journey of a thousand miles begins with a single step forward.',
  'It does not matter how slowly you go as long as you do not stop. Persistence and determination alone are omnipotent in this world.',
  'Imagination is more important than knowledge. Knowledge is limited. Imagination encircles the entire world and drives all of progress.',
  'Success is not final, failure is not fatal: it is the courage to continue that counts. Keep calm and carry on through every storm.',
]

const LONG_TEXTS = [
  'The art of typography has evolved dramatically over centuries, from carved stone inscriptions to digital screens. Each era brought new challenges and innovations. Today, with variable fonts, responsive layouts, and high-DPI displays, we have unprecedented control over how text appears. Yet the fundamental goal remains the same: clear, beautiful communication that serves the reader.',
  'Virtual scrolling is one of the most important performance techniques for rendering large lists. Instead of creating DOM elements for every item, we only render what the user can see, plus a small overscan buffer. This keeps the DOM lightweight and scrolling smooth, even with tens of thousands of items. The key challenge is accurately predicting item heights without rendering them.',
  'When building user interfaces, it is tempting to optimize prematurely. But the real art lies in knowing which optimizations matter. DOM operations are expensive — each element consumes memory, triggers style recalculation, and participates in layout. By measuring text dimensions mathematically rather than through the DOM, we can predict layouts without any browser overhead at all.',
  'Good software is built in layers of abstraction. At the bottom, we have raw pixels and bytes. Above that, rendering engines, layout algorithms, and font rasterizers. Then come the frameworks, libraries, and tools that developers use daily. Each layer hides complexity and exposes a simpler interface. The best abstractions feel invisible — they just work, letting you focus on what matters.',
  'Consider the humble paragraph: a block of text that wraps at a certain width. It seems simple until you account for word boundaries, hyphenation, CJK characters, bidirectional text, ligatures, kerning, variable-width fonts, and Unicode edge cases. Each of these adds complexity. A robust text layout engine must handle all of them correctly while remaining fast enough for real-time use.',
  'The history of writing systems spans millennia. From Sumerian cuneiform to Egyptian hieroglyphs, from Phoenician alphabets to Chinese characters, humanity has invented countless ways to record language. Each system reflects its culture — the flowing curves of Arabic calligraphy, the geometric precision of Hangul, the pictographic depth of Kanji. Modern computers must handle them all.',
  'Performance budgets help teams maintain fast applications. A typical budget might allocate 170KB of JavaScript, 100ms for time-to-interactive, and 16ms per frame for smooth animation. These constraints force creative solutions: code splitting, lazy loading, virtual scrolling, and efficient data structures. The best-performing code is often the code that never runs at all.',
  'Accessibility in web development means ensuring that everyone can use your application, regardless of ability. This includes screen reader support, keyboard navigation, sufficient color contrast, resizable text, and reduced motion preferences. Virtual lists present unique accessibility challenges — how do you convey a 10,000-item list to someone using assistive technology?',
  'The browser rendering pipeline transforms HTML, CSS, and JavaScript into pixels on screen. It proceeds through parsing, style resolution, layout, paint, and compositing. Understanding this pipeline is crucial for performance: changes that skip expensive steps (like layout) are much cheaper than those that trigger a full re-render. Transform and opacity changes, for instance, only require compositing.',
  'Modern JavaScript engines use just-in-time compilation to optimize hot code paths. V8, SpiderMonkey, and JavaScriptCore all employ multiple compilation tiers — from quick interpretation to highly optimized machine code. Understanding how these engines work can help you write faster code. Monomorphic function calls, predictable object shapes, and avoiding megamorphic property access all help the optimizer.',
]

const INTL_TEXTS = [
  '日本語テキストのレイアウトは、縦書きと横書きの両方をサポートする必要があります。文字の幅が均一であるため、グリッドベースの配置が自然に機能します。',
  '这是一段中文测试文本，用于验证虚拟列表对CJK字符的支持。每个字符宽度相同，排版规则与拉丁字母不同。',
  'النص العربي يُكتب من اليمين إلى اليسار، مما يضيف تعقيدًا إضافيًا لمحركات تخطيط النص. يجب أن تدعم القائمة الافتراضية جميع اتجاهات الكتابة.',
  '🎉 Emoji support is essential! 👨‍👩‍👧‍👦 Family emoji, 🏳️‍🌈 flag variants, and 🤖 tech symbols all have different widths. Even 🎵 music notes and ✨ sparkles deserve proper layout.',
  'Héllo wörld! Diacritical marks like ñ, ü, ç, ø, and ß are common in European languages. Proper text measurement must account for combining characters and ligatures like ﬁ and ﬂ.',
]

// ── Seeded item generation ─────────────────────────────────────
function generateItems(count: number): string[] {
  const pool = [...SHORT_TEXTS, ...MEDIUM_TEXTS, ...LONG_TEXTS, ...INTL_TEXTS]
  const items: string[] = new Array(count)
  for (let i = 0; i < count; i++) {
    items[i] = pool[i % pool.length]!
  }
  return items
}

// ── Main ───────────────────────────────────────────────────────
async function main(): Promise<void> {
  await document.fonts.ready

  const items = generateItems(ITEM_COUNT)

  // Prepare all items (one-time cost)
  const t0 = performance.now()
  const prepared: PreparedText[] = new Array(ITEM_COUNT)
  for (let i = 0; i < ITEM_COUNT; i++) {
    prepared[i] = prepare(items[i]!, FONT)
  }
  const prepareTime = performance.now() - t0

  // ── Stats panel ──────────────────────────────────────────────
  const stats = createStats(['prepare()', 'layout()', 'In DOM', 'Total height'])
  document.getElementById('stats-mount')!.appendChild(stats.element)
  stats.update({ 'prepare()': `${prepareTime.toFixed(1)}ms` })

  // ── Layout measurement ───────────────────────────────────────
  let currentWidth = 500

  function measureAllHeights(width: number): number[] {
    const t1 = performance.now()
    const layoutHeights = batchMeasureHeights(
      prepared.map(p => ({ prepared: p, maxWidth: width, lineHeight: LINE_HEIGHT }))
    )
    const elapsed = performance.now() - t1

    const heights = layoutHeights.map(h => h + ITEM_PADDING + BORDER)

    stats.update({ 'layout()': `${elapsed.toFixed(1)}ms` })
    return heights
  }

  let heights = measureAllHeights(currentWidth)

  // ── Container setup ──────────────────────────────────────────
  const container = document.getElementById('list-container')!
  container.style.width = `${currentWidth}px`

  // ── Virtual scroller ─────────────────────────────────────────
  function renderItem(item: VirtualItem): HTMLElement {
    const el = document.createElement('div')
    el.className = 'vl-item'

    const num = document.createElement('span')
    num.className = 'vl-item-number'
    num.textContent = `#${item.index}`

    const text = document.createElement('span')
    text.textContent = items[item.index]!

    el.appendChild(num)
    el.appendChild(text)
    return el
  }

  function recycleItem(el: HTMLElement, item: VirtualItem): void {
    const num = el.querySelector('.vl-item-number') as HTMLSpanElement
    const text = el.childNodes[1] as Text | HTMLSpanElement
    num.textContent = `#${item.index}`
    if (text instanceof HTMLSpanElement) {
      text.textContent = items[item.index]!
    }
  }

  const scroller = createVirtualScroller({
    container,
    heights,
    overscan: 200,
    renderItem,
    recycleItem,
  })

  function updateStats(): void {
    const range = scroller.getVisibleRange()
    const inDom = range.end - range.start
    const totalHeight = scroller.getTotalHeight()
    stats.update({
      'In DOM': `${inDom}`,
      'Total height': `${Math.round(totalHeight).toLocaleString()}px`,
    })
  }

  // Listen for scroll to update "In DOM" stat
  container.addEventListener('scroll', updateStats, { passive: true })

  scroller.update()
  updateStats()

  // ── Width slider ─────────────────────────────────────────────
  const widthSlider = createSlider({
    label: 'Width',
    min: 200,
    max: 800,
    value: currentWidth,
    step: 10,
    unit: 'px',
    onChange(value: number) {
      currentWidth = value
      container.style.width = `${value}px`
      heights = measureAllHeights(value)
      scroller.setHeights(heights)
      updateStats()
    },
  })

  // ── Jump-to control ──────────────────────────────────────────
  const jumpInput = document.createElement('input')
  jumpInput.type = 'number'
  jumpInput.min = '0'
  jumpInput.max = String(ITEM_COUNT - 1)
  jumpInput.value = '0'
  jumpInput.placeholder = '0–9999'

  const jumpBtn = createButton('Jump to', () => {
    const idx = Math.max(0, Math.min(ITEM_COUNT - 1, parseInt(jumpInput.value, 10) || 0))
    scroller.scrollToItem(idx, 'center')
    updateStats()
  })

  const jumpGroup = document.createElement('span')
  jumpGroup.className = 'jump-group'
  jumpGroup.appendChild(jumpInput)
  jumpGroup.appendChild(jumpBtn)

  // ── Assemble toolbar ─────────────────────────────────────────
  const toolbar = createToolbar(
    widthSlider.element,
    createSeparator(),
    jumpGroup,
  )
  document.getElementById('toolbar-mount')!.appendChild(toolbar)
}

main()
