import { describe, it, expect } from 'bun:test'
import { parseMarkdown } from '../../demos/markdown-editor/core/parser.ts'
import { serializeMarkdown } from '../../demos/markdown-editor/core/serializer.ts'

describe('serializeMarkdown', () => {
  it('serializes headings', () => {
    const doc = parseMarkdown('# Hello')
    expect(serializeMarkdown(doc)).toBe('# Hello')
  })

  it('serializes paragraphs', () => {
    const doc = parseMarkdown('Hello world')
    expect(serializeMarkdown(doc)).toBe('Hello world')
  })

  it('serializes inline formatting', () => {
    const doc = parseMarkdown('**bold** and *italic* and `code`')
    const result = serializeMarkdown(doc)
    expect(result).toContain('**bold**')
    expect(result).toContain('*italic*')
    expect(result).toContain('`code`')
  })

  it('serializes bullet lists', () => {
    const doc = parseMarkdown('- a\n- b')
    const result = serializeMarkdown(doc)
    expect(result).toContain('- a')
    expect(result).toContain('- b')
  })

  it('serializes ordered lists', () => {
    const doc = parseMarkdown('1. first\n2. second')
    const result = serializeMarkdown(doc)
    expect(result).toContain('1. first')
    expect(result).toContain('2. second')
  })

  it('serializes blockquotes', () => {
    const doc = parseMarkdown('> quoted')
    const result = serializeMarkdown(doc)
    expect(result).toContain('> quoted')
  })

  it('serializes code blocks', () => {
    const doc = parseMarkdown('```js\nconst x = 1\n```')
    const result = serializeMarkdown(doc)
    expect(result).toContain('```js')
    expect(result).toContain('const x = 1')
    expect(result).toContain('```')
  })

  it('serializes horizontal rules', () => {
    const doc = parseMarkdown('---')
    expect(serializeMarkdown(doc)).toBe('---')
  })

  it('serializes links', () => {
    const doc = parseMarkdown('[text](https://example.com)')
    const result = serializeMarkdown(doc)
    expect(result).toContain('[text](https://example.com)')
  })

  it('serializes strikethrough', () => {
    const doc = parseMarkdown('~~deleted~~')
    const result = serializeMarkdown(doc)
    expect(result).toContain('~~deleted~~')
  })
})

describe('round-trip', () => {
  const cases = [
    '# Title',
    'Simple paragraph',
    '**bold** and *italic*',
    '- item 1\n- item 2',
    '1. first\n2. second',
    '> a quote',
    '```js\ncode\n```',
    '---',
    '[link](https://url.com)',
    '`inline code`',
    '~~strike~~',
  ]

  for (const input of cases) {
    it(`round-trips: ${input.slice(0, 40)}`, () => {
      const doc = parseMarkdown(input)
      const output = serializeMarkdown(doc)
      const doc2 = parseMarkdown(output)
      // Compare structure (ignoring IDs)
      const strip = (d: unknown): unknown =>
        JSON.parse(JSON.stringify(d, (k, v) => (k === 'id' ? undefined : v)))
      expect(strip(doc2)).toEqual(strip(doc))
    })
  }
})
