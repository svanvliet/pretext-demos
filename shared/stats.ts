/**
 * Stats / Metrics display — lightweight metric pills for demos.
 */

export type StatsPanel = {
  element: HTMLElement
  update(values: Record<string, string | number>): void
}

export function createStats(metricNames: string[]): StatsPanel {
  const container = document.createElement('div')
  container.className = 'stats'

  const valueSpans = new Map<string, HTMLSpanElement>()

  for (const name of metricNames) {
    const pill = document.createElement('span')
    pill.className = 'metric'
    const valueSpan = document.createElement('span')
    valueSpan.className = 'metric-value'
    valueSpan.textContent = '—'
    pill.append(`${name}: `, valueSpan)
    container.appendChild(pill)
    valueSpans.set(name, valueSpan)
  }

  function update(values: Record<string, string | number>): void {
    for (const [key, val] of Object.entries(values)) {
      const span = valueSpans.get(key)
      if (span) span.textContent = String(val)
    }
  }

  return { element: container, update }
}

export type FpsCounter = {
  element: HTMLElement
  tick(now: DOMHighResTimeStamp): void
}

export function createFpsCounter(): FpsCounter {
  const pill = document.createElement('span')
  pill.className = 'metric'
  const valueSpan = document.createElement('span')
  valueSpan.className = 'metric-value'
  valueSpan.textContent = '—'
  pill.append('FPS: ', valueSpan)

  const frameTimes: number[] = []
  let lastTime = 0

  function tick(now: DOMHighResTimeStamp): void {
    if (lastTime > 0) {
      frameTimes.push(now - lastTime)
      if (frameTimes.length > 60) frameTimes.shift()
    }
    lastTime = now

    if (frameTimes.length >= 10) {
      const avg = frameTimes.reduce((a, b) => a + b, 0) / frameTimes.length
      valueSpan.textContent = String(Math.round(1000 / avg))
    }
  }

  return { element: pill, tick }
}
