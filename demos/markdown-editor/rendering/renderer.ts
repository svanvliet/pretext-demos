/**
 * Block Renderer — renders DocNode[] to DOM using Pretext for text measurement.
 *
 * Each block type has a dedicated render function. Text blocks use Pretext
 * prepareWithSegments + layoutWithLines for line-level rendering. DOM is
 * efficiently updated via block-level diffing (only re-render changed blocks).
 */
import {
  prepareWithSegments,
  layoutWithLines,
  type PreparedTextWithSegments,
  type LayoutLine,
} from '@chenglou/pretext'
import {
  type BlockNode,
  type InlineNode,
  inlineToText,
  isTextBlock,
} from '../core/types.ts'

// ── Font configuration ──

const FONTS: Record<string, string> = {
  'heading-1': '700 32px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
  'heading-2': '700 26px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
  'heading-3': '600 22px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
  'heading-4': '600 18px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
  'heading-5': '600 16px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
  'heading-6': '600 14px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
  'paragraph': '16px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
  'code': '14px "SF Mono", ui-monospace, "Cascadia Code", Menlo, monospace',
}

const LINE_HEIGHTS: Record<string, number> = {
  'heading-1': 40,
  'heading-2': 34,
  'heading-3': 30,
  'heading-4': 26,
  'heading-5': 24,
  'heading-6': 22,
  'paragraph': 24,
  'code': 22,
}

export function getFontForBlock(block: BlockNode): string {
  if (block.type === 'heading') return FONTS[`heading-${block.level}`]!
  if (block.type === 'code-block') return FONTS['code']!
  return FONTS['paragraph']!
}

export function getLineHeightForBlock(block: BlockNode): number {
  if (block.type === 'heading') return LINE_HEIGHTS[`heading-${block.level}`]!
  if (block.type === 'code-block') return LINE_HEIGHTS['code']!
  return LINE_HEIGHTS['paragraph']!
}

// ── Inline node to styled runs ──

export type StyledRun = {
  text: string
  styles: Set<string> // 'bold' | 'italic' | 'strikethrough' | 'code' | 'link'
  href?: string
}

export function flattenInlineToRuns(nodes: InlineNode[]): StyledRun[] {
  const runs: StyledRun[] = []
  walkInline(nodes, new Set(), runs)
  return runs
}

function walkInline(nodes: InlineNode[], activeStyles: Set<string>, runs: StyledRun[]): void {
  for (const node of nodes) {
    switch (node.type) {
      case 'text':
        if (node.text.length > 0) {
          runs.push({ text: node.text, styles: new Set(activeStyles) })
        }
        break
      case 'bold':
        walkInline(node.children, new Set([...activeStyles, 'bold']), runs)
        break
      case 'italic':
        walkInline(node.children, new Set([...activeStyles, 'italic']), runs)
        break
      case 'strikethrough':
        walkInline(node.children, new Set([...activeStyles, 'strikethrough']), runs)
        break
      case 'code':
        if (node.text.length > 0) {
          runs.push({ text: node.text, styles: new Set([...activeStyles, 'code']) })
        }
        break
      case 'link':
        walkInline(node.children, new Set([...activeStyles, 'link']), runs)
        // Set href on all runs that just got the 'link' style
        for (let i = runs.length - 1; i >= 0; i--) {
          const run = runs[i]!
          if (run.styles.has('link') && !run.href) {
            run.href = node.href
          } else {
            break
          }
        }
        break
      case 'line-break':
        runs.push({ text: '\n', styles: new Set(activeStyles) })
        break
    }
  }
}

// ── Line geometry (for cursor/selection) ──

export type LineGeometry = {
  y: number
  height: number
  width: number
  text: string
  charOffset: number // character offset of this line's first char in the block's text
}

export type RenderedBlock = {
  element: HTMLElement
  lines: LineGeometry[]
  totalHeight: number
  blockId: string
  contentHash: string
}

// ── Block content hashing (for diffing) ──

function hashBlock(block: BlockNode): string {
  if (isTextBlock(block)) {
    return `${block.type}:${block.type === 'heading' ? block.level : ''}:${inlineToText(block.children)}`
  }
  if (block.type === 'code-block') return `code:${block.language}:${block.content}`
  if (block.type === 'blockquote') return `bq:${block.children.map(hashBlock).join('|')}`
  if (block.type === 'bullet-list') return `ul:${block.items.length}`
  if (block.type === 'ordered-list') return `ol:${block.start}:${block.items.length}`
  if (block.type === 'horizontal-rule') return 'hr'
  if (block.type === 'image') return `img:${block.src}:${block.alt}`
  return (block as BlockNode).type
}

// ── Renderer ──

export class BlockRenderer {
  private container: HTMLElement
  private blockCache = new Map<string, RenderedBlock>()
  private editorWidth: number

  constructor(container: HTMLElement, initialWidth: number) {
    this.container = container
    this.editorWidth = initialWidth
  }

  setWidth(width: number): void {
    if (width !== this.editorWidth) {
      this.editorWidth = width
      this.blockCache.clear() // widths changed, all cached layouts invalid
    }
  }

  render(doc: BlockNode[]): void {
    const newBlockIds = new Set(doc.map(b => b.id))

    // Remove cached blocks that no longer exist
    for (const [id] of this.blockCache) {
      if (!newBlockIds.has(id)) {
        this.blockCache.delete(id)
      }
    }

    // Build new DOM
    const fragment = document.createDocumentFragment()
    for (const block of doc) {
      const hash = hashBlock(block)
      const cached = this.blockCache.get(block.id)

      if (cached && cached.contentHash === hash) {
        // Reuse existing element
        fragment.appendChild(cached.element)
      } else {
        // Render fresh
        const rendered = this.renderBlock(block)
        this.blockCache.set(block.id, rendered)
        fragment.appendChild(rendered.element)
      }
    }

    this.container.textContent = ''
    this.container.appendChild(fragment)
  }

  getRenderedBlock(blockId: string): RenderedBlock | undefined {
    return this.blockCache.get(blockId)
  }

  getBlockElement(blockId: string): HTMLElement | null {
    return this.blockCache.get(blockId)?.element ?? null
  }

  getLineGeometry(blockId: string): LineGeometry[] {
    return this.blockCache.get(blockId)?.lines ?? []
  }

  getAllBlocksInOrder(doc: BlockNode[]): RenderedBlock[] {
    const result: RenderedBlock[] = []
    for (const block of doc) {
      const rendered = this.blockCache.get(block.id)
      if (rendered) result.push(rendered)
    }
    return result
  }

  // ── Per-block renderers ──

  private renderBlock(block: BlockNode): RenderedBlock {
    switch (block.type) {
      case 'heading':
        return this.renderTextBlock(block, `ed-block ed-block-heading`, block.level)
      case 'paragraph':
        return this.renderTextBlock(block, 'ed-block ed-block-paragraph')
      case 'code-block':
        return this.renderCodeBlock(block)
      case 'blockquote':
        return this.renderBlockquote(block)
      case 'bullet-list':
        return this.renderList(block, 'ul')
      case 'ordered-list':
        return this.renderList(block, 'ol')
      case 'horizontal-rule':
        return this.renderHR(block)
      case 'image':
        return this.renderImage(block)
    }
  }

  private renderTextBlock(block: BlockNode & { children: InlineNode[] }, className: string, level?: number): RenderedBlock {
    const el = document.createElement('div')
    el.className = className
    el.dataset['blockId'] = block.id
    if (level !== undefined) el.dataset['level'] = String(level)

    const plainText = inlineToText(block.children)
    const font = getFontForBlock(block)
    const lineHeight = getLineHeightForBlock(block)

    if (plainText.length === 0) {
      // Empty block — render a placeholder space for cursor positioning
      el.innerHTML = '<br>'
      return {
        element: el,
        lines: [{ y: 0, height: lineHeight, width: 0, text: '', charOffset: 0 }],
        totalHeight: lineHeight,
        blockId: block.id,
        contentHash: hashBlock(block),
      }
    }

    // Use Pretext for layout
    const prepared = prepareWithSegments(plainText, font)
    const result = layoutWithLines(prepared, this.editorWidth, lineHeight)
    const runs = flattenInlineToRuns(block.children)

    // Render lines with inline styling
    const lines: LineGeometry[] = []
    let charOffset = 0

    for (let i = 0; i < result.lines.length; i++) {
      const line = result.lines[i]!
      const lineEl = document.createElement('div')
      const lineText = line.text
      const lineStartOffset = charOffset

      // Map line characters back to styled runs
      this.renderStyledLine(lineEl, lineText, lineStartOffset, runs)

      el.appendChild(lineEl)
      lines.push({
        y: i * lineHeight,
        height: lineHeight,
        width: line.width,
        text: lineText,
        charOffset: lineStartOffset,
      })
      charOffset += lineText.length
    }

    return {
      element: el,
      lines,
      totalHeight: result.lines.length * lineHeight,
      blockId: block.id,
      contentHash: hashBlock(block),
    }
  }

  private renderStyledLine(lineEl: HTMLElement, lineText: string, lineStartOffset: number, runs: StyledRun[]): void {
    // Find which runs overlap with this line's character range
    let runOffset = 0

    for (const run of runs) {
      const runEnd = runOffset + run.text.length
      const lineEnd = lineStartOffset + lineText.length

      // Check overlap
      const overlapStart = Math.max(runOffset, lineStartOffset)
      const overlapEnd = Math.min(runEnd, lineEnd)

      if (overlapStart < overlapEnd) {
        const text = run.text.slice(
          overlapStart - runOffset,
          overlapEnd - runOffset
        )

        if (run.styles.size === 0) {
          lineEl.appendChild(document.createTextNode(text))
        } else {
          const span = document.createElement('span')
          if (run.styles.has('bold')) span.classList.add('ed-bold')
          if (run.styles.has('italic')) span.classList.add('ed-italic')
          if (run.styles.has('strikethrough')) span.classList.add('ed-strikethrough')
          if (run.styles.has('code')) span.classList.add('ed-code-inline')
          if (run.styles.has('link')) {
            span.classList.add('ed-link')
            if (run.href) span.dataset['href'] = run.href
          }
          span.textContent = text
          lineEl.appendChild(span)
        }
      }

      runOffset = runEnd
      if (runOffset >= lineStartOffset + lineText.length) break
    }
  }

  private renderCodeBlock(block: BlockNode & { type: 'code-block' }): RenderedBlock {
    const el = document.createElement('div')
    el.className = 'ed-block ed-block-code'
    el.dataset['blockId'] = block.id

    if (block.language) {
      const langLabel = document.createElement('span')
      langLabel.className = 'ed-code-lang'
      langLabel.textContent = block.language
      el.appendChild(langLabel)
    }

    const pre = document.createElement('pre')
    pre.textContent = block.content
    el.appendChild(pre)

    const lineCount = block.content.split('\n').length
    const lh = LINE_HEIGHTS['code']!
    const lines: LineGeometry[] = []
    let offset = 0
    for (const lineText of block.content.split('\n')) {
      lines.push({
        y: lines.length * lh,
        height: lh,
        width: 0,
        text: lineText,
        charOffset: offset,
      })
      offset += lineText.length + 1 // +1 for newline
    }

    return {
      element: el,
      lines,
      totalHeight: lineCount * lh + 32, // padding
      blockId: block.id,
      contentHash: hashBlock(block),
    }
  }

  private renderBlockquote(block: BlockNode & { type: 'blockquote' }): RenderedBlock {
    const el = document.createElement('div')
    el.className = 'ed-block ed-block-blockquote'
    el.dataset['blockId'] = block.id

    for (const child of block.children) {
      const rendered = this.renderBlock(child)
      el.appendChild(rendered.element)
    }

    return {
      element: el,
      lines: [{ y: 0, height: 24, width: 0, text: '', charOffset: 0 }],
      totalHeight: el.offsetHeight || 40,
      blockId: block.id,
      contentHash: hashBlock(block),
    }
  }

  private renderList(block: BlockNode & { type: 'bullet-list' | 'ordered-list' }, tag: 'ul' | 'ol'): RenderedBlock {
    const el = document.createElement(tag)
    el.className = 'ed-block ed-block-list'
    el.dataset['blockId'] = block.id
    if (block.type === 'ordered-list') {
      (el as HTMLOListElement).start = block.start
    }

    for (const item of block.items) {
      const li = document.createElement('li')
      for (const child of item.children) {
        if (isTextBlock(child)) {
          const text = inlineToText(child.children)
          const runs = flattenInlineToRuns(child.children)
          this.renderStyledLine(li, text, 0, runs)
        } else {
          const rendered = this.renderBlock(child)
          li.appendChild(rendered.element)
        }
      }
      el.appendChild(li)
    }

    return {
      element: el,
      lines: [{ y: 0, height: 24, width: 0, text: '', charOffset: 0 }],
      totalHeight: block.items.length * 26,
      blockId: block.id,
      contentHash: hashBlock(block),
    }
  }

  private renderHR(block: BlockNode & { type: 'horizontal-rule' }): RenderedBlock {
    const el = document.createElement('hr')
    el.className = 'ed-block ed-block-hr'
    el.dataset['blockId'] = block.id
    return {
      element: el,
      lines: [],
      totalHeight: 41,
      blockId: block.id,
      contentHash: hashBlock(block),
    }
  }

  private renderImage(block: BlockNode & { type: 'image' }): RenderedBlock {
    const el = document.createElement('div')
    el.className = 'ed-block ed-block-image'
    el.dataset['blockId'] = block.id

    const img = document.createElement('img')
    img.src = block.src
    img.alt = block.alt
    if (block.title) img.title = block.title
    el.appendChild(img)

    if (block.alt) {
      const caption = document.createElement('div')
      caption.className = 'ed-image-alt'
      caption.textContent = block.alt
      el.appendChild(caption)
    }

    return {
      element: el,
      lines: [],
      totalHeight: 200, // placeholder, real height determined after image loads
      blockId: block.id,
      contentHash: hashBlock(block),
    }
  }
}
