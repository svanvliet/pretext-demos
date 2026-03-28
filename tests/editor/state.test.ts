import { describe, it, expect } from 'bun:test'
import { EditorState } from '../../demos/markdown-editor/core/state.ts'
import { inlineToText } from '../../demos/markdown-editor/core/types.ts'

function textOf(state: EditorState, idx: number): string {
  const b = state.doc[idx]!
  if (b.type === 'heading' || b.type === 'paragraph') return inlineToText(b.children)
  return ''
}

describe('EditorState', () => {
  it('initializes from markdown', () => {
    const state = new EditorState('# Hello\n\nWorld')
    expect(state.doc.length).toBe(2)
    expect(state.doc[0]!.type).toBe('heading')
    expect(state.doc[1]!.type).toBe('paragraph')
  })

  it('dispatches insert-text', () => {
    const state = new EditorState('hello')
    state.cursor = { blockIndex: 0, offset: 5 }
    state.dispatch({ type: 'insert-text', text: '!' })
    expect(textOf(state, 0)).toBe('hello!')
    expect(state.cursor.offset).toBe(6)
  })

  it('dispatches split-block', () => {
    const state = new EditorState('hello world')
    state.cursor = { blockIndex: 0, offset: 5 }
    state.dispatch({ type: 'split-block' })
    expect(state.doc.length).toBe(2)
    expect(textOf(state, 0)).toBe('hello')
    expect(textOf(state, 1)).toBe(' world')
  })

  it('dispatches undo/redo', () => {
    const state = new EditorState('hello')
    state.cursor = { blockIndex: 0, offset: 5 }

    state.dispatch({ type: 'insert-text', text: '!' })
    expect(textOf(state, 0)).toBe('hello!')

    state.dispatch({ type: 'undo' })
    expect(textOf(state, 0)).toBe('hello')

    state.dispatch({ type: 'redo' })
    expect(textOf(state, 0)).toBe('hello!')
  })

  it('dispatches set-block-type', () => {
    const state = new EditorState('hello')
    state.dispatch({ type: 'set-block-type', blockType: 'heading', level: 2 })
    expect(state.doc[0]!.type).toBe('heading')
  })

  it('getMarkdown returns serialized doc', () => {
    const state = new EditorState('# Title\n\nBody text')
    const md = state.getMarkdown()
    expect(md).toContain('# Title')
    expect(md).toContain('Body text')
  })

  it('setMarkdown replaces doc', () => {
    const state = new EditorState('old')
    state.setMarkdown('# New\n\nContent')
    expect(state.doc.length).toBe(2)
    expect(state.doc[0]!.type).toBe('heading')
  })

  it('emits events on doc change', () => {
    const state = new EditorState('hello')
    let fired = false
    state.on('doc-change', () => { fired = true })
    state.cursor = { blockIndex: 0, offset: 5 }
    state.dispatch({ type: 'insert-text', text: '!' })
    expect(fired).toBe(true)
  })

  it('cycles view mode', () => {
    const state = new EditorState('test')
    let mode: string = ''
    state.on('view-mode-change', (d) => { mode = d.mode })
    state.dispatch({ type: 'set-view-mode', mode: 'source' })
    expect(state.viewMode).toBe('source')
    expect(mode).toBe('source')
  })

  it('toggles theme', () => {
    const state = new EditorState('test')
    expect(state.theme).toBe('light')
    state.dispatch({ type: 'toggle-theme' })
    expect(state.theme).toBe('dark')
    state.dispatch({ type: 'toggle-theme' })
    expect(state.theme).toBe('light')
  })

  it('select-all selects entire doc', () => {
    const state = new EditorState('hello\n\nworld')
    state.dispatch({ type: 'select-all' })
    expect(state.selection).not.toBeNull()
    expect(state.selection!.anchor.blockIndex).toBe(0)
    expect(state.selection!.focus.blockIndex).toBe(1)
  })
})
