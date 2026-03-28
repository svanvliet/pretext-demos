import { describe, it, expect } from 'bun:test'
import { parseMarkdown } from '../../demos/markdown-editor/core/parser.ts'

describe('parseMarkdown', () => {
  it('parses headings', () => {
    const doc = parseMarkdown('# Hello\n\n## World')
    expect(doc.length).toBe(2)
    expect(doc[0]!.type).toBe('heading')
    if (doc[0]!.type === 'heading') {
      expect(doc[0]!.level).toBe(1)
      expect(doc[0]!.children[0]).toEqual({ type: 'text', text: 'Hello' })
    }
    if (doc[1]!.type === 'heading') {
      expect(doc[1]!.level).toBe(2)
    }
  })

  it('parses paragraphs', () => {
    const doc = parseMarkdown('Hello world')
    expect(doc.length).toBe(1)
    expect(doc[0]!.type).toBe('paragraph')
  })

  it('parses inline formatting', () => {
    const doc = parseMarkdown('**bold** and *italic* and `code`')
    expect(doc.length).toBe(1)
    if (doc[0]!.type === 'paragraph') {
      const children = doc[0]!.children
      expect(children[0]!.type).toBe('bold')
      expect(children[2]!.type).toBe('italic')
      expect(children[4]!.type).toBe('code')
    }
  })

  it('parses bullet lists', () => {
    const doc = parseMarkdown('- item 1\n- item 2\n- item 3')
    expect(doc.length).toBe(1)
    expect(doc[0]!.type).toBe('bullet-list')
    if (doc[0]!.type === 'bullet-list') {
      expect(doc[0]!.items.length).toBe(3)
    }
  })

  it('parses ordered lists', () => {
    const doc = parseMarkdown('1. first\n2. second')
    expect(doc.length).toBe(1)
    expect(doc[0]!.type).toBe('ordered-list')
    if (doc[0]!.type === 'ordered-list') {
      expect(doc[0]!.items.length).toBe(2)
      expect(doc[0]!.start).toBe(1)
    }
  })

  it('parses blockquotes', () => {
    const doc = parseMarkdown('> quoted text')
    expect(doc.length).toBe(1)
    expect(doc[0]!.type).toBe('blockquote')
    if (doc[0]!.type === 'blockquote') {
      expect(doc[0]!.children.length).toBe(1)
      expect(doc[0]!.children[0]!.type).toBe('paragraph')
    }
  })

  it('parses code blocks', () => {
    const doc = parseMarkdown('```typescript\nconst x = 1\n```')
    expect(doc.length).toBe(1)
    expect(doc[0]!.type).toBe('code-block')
    if (doc[0]!.type === 'code-block') {
      expect(doc[0]!.language).toBe('typescript')
      expect(doc[0]!.content).toBe('const x = 1')
    }
  })

  it('parses horizontal rules', () => {
    const doc = parseMarkdown('---')
    expect(doc.length).toBe(1)
    expect(doc[0]!.type).toBe('horizontal-rule')
  })

  it('parses images', () => {
    const doc = parseMarkdown('![alt text](https://example.com/img.png "title")')
    expect(doc.length).toBe(1)
    expect(doc[0]!.type).toBe('paragraph')
    // Images in a paragraph context are wrapped in a paragraph by remark
  })

  it('parses links', () => {
    const doc = parseMarkdown('[click here](https://example.com)')
    expect(doc.length).toBe(1)
    if (doc[0]!.type === 'paragraph') {
      expect(doc[0]!.children[0]!.type).toBe('link')
      if (doc[0]!.children[0]!.type === 'link') {
        expect(doc[0]!.children[0]!.href).toBe('https://example.com')
      }
    }
  })

  it('parses strikethrough (GFM)', () => {
    const doc = parseMarkdown('~~deleted~~')
    expect(doc.length).toBe(1)
    if (doc[0]!.type === 'paragraph') {
      expect(doc[0]!.children[0]!.type).toBe('strikethrough')
    }
  })

  it('parses complex document', () => {
    const md = `# Title

Some paragraph with **bold** and *italic*.

- bullet 1
- bullet 2

> A quote

\`\`\`js
console.log("hi")
\`\`\`

---`
    const doc = parseMarkdown(md)
    expect(doc.length).toBe(6)
    expect(doc[0]!.type).toBe('heading')
    expect(doc[1]!.type).toBe('paragraph')
    expect(doc[2]!.type).toBe('bullet-list')
    expect(doc[3]!.type).toBe('blockquote')
    expect(doc[4]!.type).toBe('code-block')
    expect(doc[5]!.type).toBe('horizontal-rule')
  })

  it('assigns unique ids to all blocks', () => {
    const doc = parseMarkdown('# A\n\n## B\n\nparagraph')
    const ids = doc.map(b => b.id)
    const unique = new Set(ids)
    expect(unique.size).toBe(ids.length)
  })
})
