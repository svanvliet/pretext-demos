/**
 * RAF Scheduler — coalesced requestAnimationFrame scheduling.
 *
 * Pattern: events call schedule(), which deduplicates into a single
 * render per frame. Continuous animation is opt-in via start()/stop()
 * or returning `true` from the render function.
 */

export type RenderFn = (now: DOMHighResTimeStamp) => boolean | void

export type Scheduler = {
  /** Schedule a single render on the next frame (coalesced). */
  schedule(): void
  /** Start continuous animation (render every frame). */
  start(): void
  /** Stop continuous animation. */
  stop(): void
  /** Whether continuous animation is running. */
  readonly running: boolean
}

export function createScheduler(render: RenderFn): Scheduler {
  let rafId: number | null = null
  let continuous = false

  function tick(now: DOMHighResTimeStamp): void {
    rafId = null
    const again = render(now)
    if (again === true || continuous) {
      rafId = requestAnimationFrame(tick)
    }
  }

  function schedule(): void {
    if (rafId !== null) return
    rafId = requestAnimationFrame(tick)
  }

  function start(): void {
    continuous = true
    schedule()
  }

  function stop(): void {
    continuous = false
    if (rafId !== null) {
      cancelAnimationFrame(rafId)
      rafId = null
    }
  }

  return {
    schedule,
    start,
    stop,
    get running() { return continuous },
  }
}

/**
 * Event queue — capture input events, drain once per render frame.
 *
 * Usage:
 *   const eq = createEventQueue({ sliderValue: null as number | null, clicked: false })
 *   slider.oninput = () => { eq.events.sliderValue = parseInt(slider.value); scheduler.schedule() }
 *   // In render: const ev = eq.drain()
 */
export type EventQueue<T> = {
  /** Mutable event state — write from event handlers. */
  events: T
  /** Return current events and reset to initial values. */
  drain(): T
}

export function createEventQueue<T extends Record<string, unknown>>(initial: T): EventQueue<T> {
  const events = { ...initial }

  function drain(): T {
    const snapshot = { ...events }
    Object.assign(events, initial)
    return snapshot
  }

  return { events, drain }
}

/**
 * Convenience: wait for fonts then schedule first render.
 */
export function onFontsReady(scheduler: Scheduler): void {
  document.fonts.ready.then(() => scheduler.schedule())
}
