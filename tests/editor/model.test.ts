import { describe, it, expect } from 'bun:test'
import { parseMarkdown } from '../../demos/markdown-editor/core/parser.ts'
import {
  insertText,
  deleteText,
  splitBlock,
  mergeBlockBackward,
  setBlockType,
  deleteRange,
  createEmptyParagraph,
} from '../../demos/markdown-editor/core/model.ts'
import { inlineToText } from '../../demos/markdown-editor/core/types.ts'

function textOf(doc: import('../../demos/markdown-editor/core/types.ts').BlockNode[], idx: number): string {
  const b = doc[idx]!
  if (b.type === 'heading' || b.type === 'paragraph') return inlineToText(b.children)
  if (b.type === 'code-block') return b.content
  return ''
}

describe('insertText', () => {
  it('inserts at beginning', () => {
    const doc = parseMarkdown('hello')
    const { doc: d2, cursor } = insertText(doc, { blockIndex: 0, offset: 0 }, 'X')
    expect(textOf(d2, 0)).toBe('Xhello')
    expect(cursor.offset).toBe(1)
  })

  it('inserts in middle', () => {
    const doc = parseMarkdown('hello')
    const { doc: d2 } = insertText(doc, { blockIndex: 0, offset: 2 }, 'XX')
    expect(textOf(d2, 0)).toBe('heXXllo')
  })

  it('inserts at end', () => {
    const doc = parseMarkdown('hello')
    const { doc: d2 } = insertText(doc, { blockIndex: 0, offset: 5 }, '!')
    expect(textOf(d2, 0)).toBe('hello!')
  })
})

describe('deleteText', () => {
  it('deletes backward', () => {
    const doc = parseMarkdown('hello')
    const { doc: d2, cursor } = deleteText(doc, { blockIndex: 0, offset: 3 }, 'backward')
    expect(textOf(d2, 0)).toBe('helo')
    expect(cursor.offset).toBe(2)
  })

  it('deletes forward', () => {
    const doc = parseMarkdown('hello')
    const { doc: d2, cursor } = deleteText(doc, { blockIndex: 0, offset: 1 }, 'forward')
    expect(textOf(d2, 0)).toBe('hllo')
    expect(cursor.offset).toBe(1)
  })

  it('backward at offset 0 merges with previous block', () => {
    const doc = parseMarkdown('first\n\nsecond')
    expect(doc.length).toBe(2)
    const { doc: d2 } = deleteText(doc, { blockIndex: 1, offset: 0 }, 'backward')
    expect(d2.length).toBe(1)
    expect(textOf(d2, 0)).toBe('firstsecond')
  })
})

describe('splitBlock', () => {
  it('splits paragraph in two', () => {
    const doc = parseMarkdown('hello world')
    const { doc: d2, cursor } = splitBlock(doc, { blockIndex: 0, offset: 5 })
    expect(d2.length).toBe(2)
    expect(textOf(d2, 0)).toBe('hello')
    expect(textOf(d2, 1)).toBe(' world')
    expect(cursor.blockIndex).toBe(1)
    expect(cursor.offset).toBe(0)
  })

  it('splits at beginning creates empty first block', () => {
    const doc = parseMarkdown('hello')
    const { doc: d2 } = splitBlock(doc, { blockIndex: 0, offset: 0 })
    expect(d2.length).toBe(2)
    expect(textOf(d2, 0)).toBe('')
    expect(textOf(d2, 1)).toBe('hello')
  })
})

describe('mergeBlockBackward', () => {
  it('merges two paragraphs', () => {
    const doc = parseMarkdown('first\n\nsecond')
    const { doc: d2, cursor } = mergeBlockBackward(doc, 1)
    expect(d2.length).toBe(1)
    expect(textOf(d2, 0)).toBe('firstsecond')
    expect(cursor.offset).toBe(5) // after "first"
  })
})

describe('setBlockType', () => {
  it('converts paragraph to heading', () => {
    const doc = parseMarkdown('hello')
    const d2 = setBlockType(doc, 0, 'heading', 2)
    expect(d2[0]!.type).toBe('heading')
    if (d2[0]!.type === 'heading') {
      expect(d2[0]!.level).toBe(2)
    }
  })

  it('converts heading to paragraph', () => {
    const doc = parseMarkdown('# hello')
    const d2 = setBlockType(doc, 0, 'paragraph')
    expect(d2[0]!.type).toBe('paragraph')
    expect(textOf(d2, 0)).toBe('hello')
  })
})

describe('deleteRange', () => {
  it('deletes within single block', () => {
    const doc = parseMarkdown('hello world')
    const { doc: d2, cursor } = deleteRange(doc, {
      anchor: { blockIndex: 0, offset: 2 },
      focus: { blockIndex: 0, offset: 7 },
    })
    expect(textOf(d2, 0)).toBe('heorld')
    expect(cursor.offset).toBe(2)
  })

  it('deletes across blocks', () => {
    const doc = parseMarkdown('first\n\nsecond\n\nthird')
    expect(doc.length).toBe(3)
    const { doc: d2 } = deleteRange(doc, {
      anchor: { blockIndex: 0, offset: 3 },
      focus: { blockIndex: 2, offset: 2 },
    })
    expect(d2.length).toBe(1)
    expect(textOf(d2, 0)).toBe('firird')
  })
})
