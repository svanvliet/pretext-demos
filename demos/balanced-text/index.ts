import { createScheduler, onFontsReady } from '../../shared/scheduler.ts'
import { createToggle, createSlider, createToolbar, createSeparator } from '../../shared/controls.ts'
import { createStats } from '../../shared/stats.ts'
import {
  findBalancedWidth,
  computeRaggednessForPrepared,
  prepareWithSegments,
  type PreparedTextWithSegments,
} from '../../shared/layout-utils.ts'

// ── Config ──────────────────────────────────────────────────────

const FONT = '15px "Helvetica Neue", Helvetica, Arial, sans-serif'
const LINE_HEIGHT = 22

const cardTexts = [
  "The quick brown fox jumps over the lazy dog near the riverbank.",
  "In the beginning was the Word, and the Word was with God.",
  "To be or not to be, that is the question.",
  "AGI 春天到了. بدأت الرحلة 🚀 — the journey begins.",
  "A user interface is like a joke. If you have to explain it, it's not that good.",
  "The best code is no code at all. Every line of code is a liability.",
  "她说：这个世界上最快乐的事，莫过于为理想而奋斗。",
  "Simple things should be simple, complex things should be possible.",
  "Performance is not just about speed. It's about respecting your users' time and attention.",
  "The only way to go fast is to go well.",
  "Everything should be made as simple as possible, but not simpler.",
  "First, solve the problem. Then, write the code. 🎯",
]

// ── DOM refs ────────────────────────────────────────────────────

const toolbarEl = document.getElementById('toolbar')!
const statsEl = document.getElementById('stats')!
const gridEl = document.getElementById('grid')!

// ── Controls ────────────────────────────────────────────────────

let balanced = false
let maxWidth = 320

const toggle = createToggle({
  labelA: 'CSS Default',
  labelB: 'Balanced',
  onChange: (v) => { balanced = v; scheduler.schedule() },
})

const widthSlider = createSlider({
  label: 'Max width',
  min: 200,
  max: 500,
  value: maxWidth,
  unit: 'px',
  onChange: (v) => { maxWidth = v; recalculate(); scheduler.schedule() },
})

toolbarEl.appendChild(createToolbar(toggle.element, createSeparator(), widthSlider.element))

// ── Stats ───────────────────────────────────────────────────────

const stats = createStats(['Avg improvement', 'Computation time'])
statsEl.appendChild(stats.element)

// ── Card data ───────────────────────────────────────────────────

type CardData = {
  text: string
  prepared: PreparedTextWithSegments
  textEl: HTMLElement
  metricsEl: HTMLElement
  cssRag: number
  balancedRag: number
  balancedWidth: number
  lineCount: number
}

const cards: CardData[] = []

function createCard(text: string): CardData {
  const card = document.createElement('div')
  card.className = 'card'

  const textEl = document.createElement('div')
  textEl.className = 'card-text'
  textEl.textContent = text
  card.appendChild(textEl)

  const metricsEl = document.createElement('div')
  metricsEl.className = 'card-metrics'
  card.appendChild(metricsEl)

  gridEl.appendChild(card)

  const prepared = prepareWithSegments(text, FONT)

  return {
    text,
    prepared,
    textEl,
    metricsEl,
    cssRag: 0,
    balancedRag: 0,
    balancedWidth: 0,
    lineCount: 0,
  }
}

for (const text of cardTexts) {
  cards.push(createCard(text))
}

// ── Layout calculation ──────────────────────────────────────────

let computeTimeMs = 0

function recalculate(): void {
  const t0 = performance.now()

  for (const card of cards) {
    card.cssRag = computeRaggednessForPrepared(card.prepared, maxWidth)

    const result = findBalancedWidth(card.prepared, maxWidth, LINE_HEIGHT)
    card.balancedWidth = result.width
    card.balancedRag = result.raggedness
    card.lineCount = result.lineCount
  }

  computeTimeMs = performance.now() - t0
}

// ── Rendering ───────────────────────────────────────────────────

function ragClass(score: number): string {
  if (score < 2000) return 'rag-low'
  if (score < 10000) return 'rag-mid'
  return 'rag-high'
}

function ragBarWidth(score: number): number {
  // Scale to 0–80px; clamp large values
  return Math.min(80, Math.max(2, Math.sqrt(score) * 0.6))
}

function formatRag(score: number): string {
  if (score >= 1000) return `${(score / 1000).toFixed(1)}k`
  return String(score)
}

function render(): void {
  let totalImprovement = 0
  let improvementCount = 0

  for (const card of cards) {
    const width = balanced ? card.balancedWidth : maxWidth

    card.textEl.style.width = `${width}px`
    card.textEl.style.maxWidth = `${maxWidth}px`

    // Compute improvement %
    let improvement = 0
    if (card.cssRag > 0) {
      improvement = ((card.cssRag - card.balancedRag) / card.cssRag) * 100
      totalImprovement += improvement
      improvementCount++
    }

    const cssClass = ragClass(card.cssRag)
    const balClass = ragClass(card.balancedRag)
    const widthLabel = balanced
      ? `${maxWidth}px → ${card.balancedWidth}px`
      : `${maxWidth}px`

    card.metricsEl.innerHTML = `
      <div class="row">
        <span class="label-dim">CSS rag:</span>
        <span class="rag-bar ${cssClass}" style="width:${ragBarWidth(card.cssRag)}px"></span>
        <span class="label-val">${formatRag(card.cssRag)}</span>
      </div>
      <div class="row">
        <span class="label-dim">Bal rag:</span>
        <span class="rag-bar ${balClass}" style="width:${ragBarWidth(card.balancedRag)}px"></span>
        <span class="label-val">${formatRag(card.balancedRag)}</span>
      </div>
      <div class="row">
        <span class="label-dim">Width:</span>
        <span class="label-val">${widthLabel}</span>
      </div>
      <div class="row">
        <span class="label-dim">Lines:</span>
        <span class="label-val">${card.lineCount}</span>
      </div>
    `
  }

  const avgImprovement = improvementCount > 0
    ? (totalImprovement / improvementCount).toFixed(1)
    : '—'

  stats.update({
    'Avg improvement': `${avgImprovement}%`,
    'Computation time': `${computeTimeMs.toFixed(2)}ms`,
  })
}

// ── Scheduler ───────────────────────────────────────────────────

const scheduler = createScheduler(() => {
  render()
})

// Initial calculation and render
recalculate()
onFontsReady(scheduler)
