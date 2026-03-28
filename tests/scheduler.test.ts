import { describe, it, expect } from 'bun:test'
import { createScheduler, createEventQueue } from '../shared/scheduler.ts'

describe('createEventQueue', () => {
  it('returns initial values on first drain', () => {
    const eq = createEventQueue({ x: null as number | null, clicked: false })
    const drained = eq.drain()
    expect(drained.x).toBeNull()
    expect(drained.clicked).toBe(false)
  })

  it('captures mutations and resets on drain', () => {
    const eq = createEventQueue({ x: null as number | null, clicked: false })
    eq.events.x = 42
    eq.events.clicked = true

    const drained = eq.drain()
    expect(drained.x).toBe(42)
    expect(drained.clicked).toBe(true)

    // After drain, events are reset
    expect(eq.events.x).toBeNull()
    expect(eq.events.clicked).toBe(false)
  })

  it('drains independently each time', () => {
    const eq = createEventQueue({ count: 0 })
    eq.events.count = 5
    eq.drain()
    eq.events.count = 10
    const d2 = eq.drain()
    expect(d2.count).toBe(10)
  })
})

describe('createScheduler', () => {
  it('exposes running state', () => {
    // Mock requestAnimationFrame for bun test environment
    const origRaf = globalThis.requestAnimationFrame
    const origCaf = globalThis.cancelAnimationFrame
    let nextId = 1
    globalThis.requestAnimationFrame = () => nextId++
    globalThis.cancelAnimationFrame = () => {}

    try {
      const scheduler = createScheduler(() => {})
      expect(scheduler.running).toBe(false)
      scheduler.start()
      expect(scheduler.running).toBe(true)
      scheduler.stop()
      expect(scheduler.running).toBe(false)
    } finally {
      globalThis.requestAnimationFrame = origRaf
      globalThis.cancelAnimationFrame = origCaf
    }
  })
})
