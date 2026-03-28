import { describe, it, expect } from 'bun:test'
import { History, type HistoryEntry } from '../../demos/markdown-editor/core/history.ts'

function makeEntry(text: string, ts = Date.now()): HistoryEntry {
  return {
    doc: [{ type: 'paragraph', children: [{ type: 'text', text }], id: 'test' }],
    cursor: { blockIndex: 0, offset: 0 },
    selection: null,
    timestamp: ts,
  }
}

describe('History', () => {
  it('starts empty', () => {
    const h = new History()
    expect(h.canUndo()).toBe(false)
    expect(h.canRedo()).toBe(false)
  })

  it('push + undo', () => {
    const h = new History()
    h.push(makeEntry('state1', 0), true)
    h.push(makeEntry('state2', 1000), true)
    expect(h.canUndo()).toBe(true)

    const current = makeEntry('state3', 2000)
    const undone = h.undo(current)
    expect(undone).not.toBeNull()
    // After undo, we should be able to redo
    expect(h.canRedo()).toBe(true)
  })

  it('redo after undo', () => {
    const h = new History()
    h.push(makeEntry('state1', 0), true)
    const current = makeEntry('state2', 1000)
    const undone = h.undo(current)!
    const redone = h.redo(undone)
    expect(redone).not.toBeNull()
  })

  it('new push clears redo stack', () => {
    const h = new History()
    h.push(makeEntry('state1', 0), true)
    const current = makeEntry('state2', 1000)
    h.undo(current)
    expect(h.canRedo()).toBe(true)

    h.push(makeEntry('state3', 2000), true)
    expect(h.canRedo()).toBe(false)
  })

  it('groups changes within timeout', () => {
    const h = new History(500)
    h.push(makeEntry('a', 1000), true)
    h.push(makeEntry('b', 1100))  // within 500ms
    h.push(makeEntry('c', 1200))  // within 500ms of b

    // Only one effective undo entry (grouped)
    const current = makeEntry('d', 2000)
    const undone = h.undo(current)
    expect(undone).not.toBeNull()
    // Should not be able to undo further
    expect(h.canUndo()).toBe(false)
  })

  it('force new group creates separate entries', () => {
    const h = new History(500)
    h.push(makeEntry('a', 1000), true)
    h.push(makeEntry('b', 1100), true)  // forced new group

    const current = makeEntry('c', 2000)
    h.undo(current) // undoes b
    expect(h.canUndo()).toBe(true) // can still undo a
  })

  it('clear empties both stacks', () => {
    const h = new History()
    h.push(makeEntry('a', 0), true)
    h.push(makeEntry('b', 1000), true)
    h.clear()
    expect(h.canUndo()).toBe(false)
    expect(h.canRedo()).toBe(false)
  })
})
