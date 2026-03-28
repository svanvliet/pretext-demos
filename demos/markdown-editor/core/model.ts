/**
 * Document Model — pure functions for document mutations.
 */
import {
  generateId,
  inlineToText,
  isTextBlock,
  type BlockNode,
  type InlineNode,
  type CursorPosition,
  type SelectionRange,
  type ParagraphNode,
  type TextBlockNode,
} from './types.ts'

// ── Block operations ──

export function insertBlockAfter(doc: BlockNode[], afterIndex: number, block: BlockNode): BlockNode[] {
  const result = [...doc]
  result.splice(afterIndex + 1, 0, block)
  return result
}

export function removeBlock(doc: BlockNode[], index: number): BlockNode[] {
  const result = [...doc]
  result.splice(index, 1)
  return result
}

export function replaceBlock(doc: BlockNode[], index: number, block: BlockNode): BlockNode[] {
  const result = [...doc]
  result[index] = block
  return result
}

/**
 * Split a text block at the cursor offset into two blocks.
 * The first block keeps text before the cursor, the second gets text after.
 */
export function splitBlock(
  doc: BlockNode[],
  position: CursorPosition
): { doc: BlockNode[]; cursor: CursorPosition } {
  const block = doc[position.blockIndex]
  if (!block || !isTextBlock(block)) {
    // For non-text blocks, insert a new paragraph after
    const newPara: ParagraphNode = { type: 'paragraph', children: [{ type: 'text', text: '' }], id: generateId() }
    return {
      doc: insertBlockAfter(doc, position.blockIndex, newPara),
      cursor: { blockIndex: position.blockIndex + 1, offset: 0 },
    }
  }

  const text = inlineToText(block.children)
  const before = text.slice(0, position.offset)
  const after = text.slice(position.offset)

  const firstBlock: BlockNode = {
    ...block,
    children: [{ type: 'text', text: before }],
  }
  const secondBlock: ParagraphNode = {
    type: 'paragraph',
    children: [{ type: 'text', text: after }],
    id: generateId(),
  }

  const result = [...doc]
  result[position.blockIndex] = firstBlock
  result.splice(position.blockIndex + 1, 0, secondBlock)

  return {
    doc: result,
    cursor: { blockIndex: position.blockIndex + 1, offset: 0 },
  }
}

/**
 * Merge a block with the block before it.
 * Only works for text blocks — the text of the current block is appended to the previous.
 */
export function mergeBlockBackward(
  doc: BlockNode[],
  blockIndex: number
): { doc: BlockNode[]; cursor: CursorPosition } {
  if (blockIndex <= 0) return { doc, cursor: { blockIndex: 0, offset: 0 } }

  const prevBlock = doc[blockIndex - 1]!
  const currentBlock = doc[blockIndex]!

  if (!isTextBlock(prevBlock) || !isTextBlock(currentBlock)) {
    // Can't merge non-text blocks — just remove current if empty
    return {
      doc: removeBlock(doc, blockIndex),
      cursor: { blockIndex: blockIndex - 1, offset: getBlockTextLength(prevBlock) },
    }
  }

  const prevText = inlineToText(prevBlock.children)
  const currentText = inlineToText(currentBlock.children)
  const cursorOffset = prevText.length

  const merged: BlockNode = {
    ...prevBlock,
    children: [{ type: 'text', text: prevText + currentText }],
  }

  const result = [...doc]
  result[blockIndex - 1] = merged
  result.splice(blockIndex, 1)

  return {
    doc: result,
    cursor: { blockIndex: blockIndex - 1, offset: cursorOffset },
  }
}

// ── Text operations ──

export function insertText(
  doc: BlockNode[],
  position: CursorPosition,
  text: string
): { doc: BlockNode[]; cursor: CursorPosition } {
  const block = doc[position.blockIndex]
  if (!block || !isTextBlock(block)) return { doc, cursor: position }

  const currentText = inlineToText(block.children)
  const newText = currentText.slice(0, position.offset) + text + currentText.slice(position.offset)

  const updated: BlockNode = {
    ...block,
    children: [{ type: 'text', text: newText }],
  }

  return {
    doc: replaceBlock(doc, position.blockIndex, updated),
    cursor: { blockIndex: position.blockIndex, offset: position.offset + text.length },
  }
}

export function deleteText(
  doc: BlockNode[],
  position: CursorPosition,
  direction: 'backward' | 'forward'
): { doc: BlockNode[]; cursor: CursorPosition } {
  const block = doc[position.blockIndex]
  if (!block) return { doc, cursor: position }

  if (isTextBlock(block)) {
    const text = inlineToText(block.children)

    if (direction === 'backward') {
      if (position.offset === 0) {
        return mergeBlockBackward(doc, position.blockIndex)
      }
      const newText = text.slice(0, position.offset - 1) + text.slice(position.offset)
      const updated: BlockNode = { ...block, children: [{ type: 'text', text: newText }] }
      return {
        doc: replaceBlock(doc, position.blockIndex, updated),
        cursor: { blockIndex: position.blockIndex, offset: position.offset - 1 },
      }
    } else {
      if (position.offset >= text.length) {
        // At end of block — merge next block into this one
        if (position.blockIndex < doc.length - 1) {
          const nextBlock = doc[position.blockIndex + 1]!
          if (isTextBlock(nextBlock)) {
            const nextText = inlineToText(nextBlock.children)
            const merged: BlockNode = { ...block, children: [{ type: 'text', text: text + nextText }] }
            const result = [...doc]
            result[position.blockIndex] = merged
            result.splice(position.blockIndex + 1, 1)
            return { doc: result, cursor: position }
          }
        }
        return { doc, cursor: position }
      }
      const newText = text.slice(0, position.offset) + text.slice(position.offset + 1)
      const updated: BlockNode = { ...block, children: [{ type: 'text', text: newText }] }
      return {
        doc: replaceBlock(doc, position.blockIndex, updated),
        cursor: position,
      }
    }
  }

  // For code blocks
  if (block.type === 'code-block') {
    const text = block.content
    if (direction === 'backward' && position.offset > 0) {
      const newContent = text.slice(0, position.offset - 1) + text.slice(position.offset)
      return {
        doc: replaceBlock(doc, position.blockIndex, { ...block, content: newContent }),
        cursor: { blockIndex: position.blockIndex, offset: position.offset - 1 },
      }
    }
    if (direction === 'forward' && position.offset < text.length) {
      const newContent = text.slice(0, position.offset) + text.slice(position.offset + 1)
      return {
        doc: replaceBlock(doc, position.blockIndex, { ...block, content: newContent }),
        cursor: position,
      }
    }
  }

  return { doc, cursor: position }
}

export function deleteRange(
  doc: BlockNode[],
  range: SelectionRange
): { doc: BlockNode[]; cursor: CursorPosition } {
  const { start, end } = normalizeSelectionRange(range)

  if (start.blockIndex === end.blockIndex) {
    // Same block — remove text between offsets
    const block = doc[start.blockIndex]!
    if (isTextBlock(block)) {
      const text = inlineToText(block.children)
      const newText = text.slice(0, start.offset) + text.slice(end.offset)
      const updated: BlockNode = { ...block, children: [{ type: 'text', text: newText }] }
      return {
        doc: replaceBlock(doc, start.blockIndex, updated),
        cursor: start,
      }
    }
    return { doc, cursor: start }
  }

  // Multi-block selection: keep start of first block + end of last block, remove middle blocks
  const firstBlock = doc[start.blockIndex]!
  const lastBlock = doc[end.blockIndex]!

  let firstText = ''
  let lastText = ''

  if (isTextBlock(firstBlock)) {
    firstText = inlineToText(firstBlock.children).slice(0, start.offset)
  }
  if (isTextBlock(lastBlock)) {
    lastText = inlineToText(lastBlock.children).slice(end.offset)
  }

  const merged: BlockNode = {
    ...firstBlock,
    ...(isTextBlock(firstBlock) ? { children: [{ type: 'text', text: firstText + lastText }] } : {}),
  } as BlockNode

  const result = [...doc]
  result.splice(start.blockIndex, end.blockIndex - start.blockIndex + 1, merged)

  return { doc: result, cursor: start }
}

// ── Block type conversion ──

export function setBlockType(
  doc: BlockNode[],
  blockIndex: number,
  newType: string,
  level?: number
): BlockNode[] {
  const block = doc[blockIndex]
  if (!block) return doc

  const text = isTextBlock(block) ? inlineToText(block.children) : ''

  let newBlock: BlockNode
  switch (newType) {
    case 'heading':
      newBlock = {
        type: 'heading',
        level: (level ?? 1) as 1 | 2 | 3 | 4 | 5 | 6,
        children: [{ type: 'text', text }],
        id: block.id,
      }
      break
    case 'paragraph':
      newBlock = {
        type: 'paragraph',
        children: [{ type: 'text', text }],
        id: block.id,
      }
      break
    case 'code-block':
      newBlock = { type: 'code-block', language: '', content: text, id: block.id }
      break
    case 'blockquote':
      newBlock = {
        type: 'blockquote',
        children: [{ type: 'paragraph', children: [{ type: 'text', text }], id: generateId() }],
        id: block.id,
      }
      break
    case 'bullet-list':
      newBlock = {
        type: 'bullet-list',
        items: [{ children: [{ type: 'paragraph', children: [{ type: 'text', text }], id: generateId() }] }],
        id: block.id,
      }
      break
    case 'ordered-list':
      newBlock = {
        type: 'ordered-list',
        start: 1,
        items: [{ children: [{ type: 'paragraph', children: [{ type: 'text', text }], id: generateId() }] }],
        id: block.id,
      }
      break
    case 'horizontal-rule':
      newBlock = { type: 'horizontal-rule', id: block.id }
      break
    default:
      return doc
  }

  return replaceBlock(doc, blockIndex, newBlock)
}

// ── Helpers ──

function getBlockTextLength(block: BlockNode): number {
  if (isTextBlock(block)) return inlineToText(block.children).length
  if (block.type === 'code-block') return block.content.length
  return 0
}

function normalizeSelectionRange(range: SelectionRange): { start: CursorPosition; end: CursorPosition } {
  const { anchor, focus } = range
  if (
    anchor.blockIndex < focus.blockIndex ||
    (anchor.blockIndex === focus.blockIndex && anchor.offset <= focus.offset)
  ) {
    return { start: anchor, end: focus }
  }
  return { start: focus, end: anchor }
}

export function createEmptyParagraph(): ParagraphNode {
  return { type: 'paragraph', children: [{ type: 'text', text: '' }], id: generateId() }
}
