/**
 * Markdown Parser — Markdown string → DocNode[]
 *
 * Uses remark-parse to produce an mdast AST, then transforms it to our internal model.
 */
import { unified } from 'unified'
import remarkParse from 'remark-parse'
import remarkGfm from 'remark-gfm'
import type { Root, RootContent, PhrasingContent } from 'mdast'
import {
  generateId,
  type BlockNode,
  type InlineNode,
  type ListItemNode,
} from './types.ts'

const processor = unified().use(remarkParse).use(remarkGfm)

export function parseMarkdown(markdown: string): BlockNode[] {
  const tree = processor.parse(markdown) as Root
  return transformChildren(tree.children)
}

function transformChildren(nodes: RootContent[]): BlockNode[] {
  const result: BlockNode[] = []
  for (const node of nodes) {
    const block = transformBlock(node)
    if (block) result.push(block)
  }
  return result
}

function transformBlock(node: RootContent): BlockNode | null {
  switch (node.type) {
    case 'heading':
      return {
        type: 'heading',
        level: node.depth as 1 | 2 | 3 | 4 | 5 | 6,
        children: transformInlineNodes(node.children),
        id: generateId(),
      }

    case 'paragraph':
      return {
        type: 'paragraph',
        children: transformInlineNodes(node.children),
        id: generateId(),
      }

    case 'blockquote':
      return {
        type: 'blockquote',
        children: transformChildren(node.children),
        id: generateId(),
      }

    case 'list':
      if (node.ordered) {
        return {
          type: 'ordered-list',
          start: node.start ?? 1,
          items: node.children.map(transformListItem),
          id: generateId(),
        }
      }
      return {
        type: 'bullet-list',
        items: node.children.map(transformListItem),
        id: generateId(),
      }

    case 'code':
      return {
        type: 'code-block',
        language: node.lang ?? '',
        content: node.value,
        id: generateId(),
      }

    case 'thematicBreak':
      return {
        type: 'horizontal-rule',
        id: generateId(),
      }

    case 'image':
      return {
        type: 'image',
        src: node.url,
        alt: node.alt ?? '',
        title: node.title ?? undefined,
        id: generateId(),
      }

    case 'html':
      // Treat raw HTML as a paragraph with the HTML as text
      return {
        type: 'paragraph',
        children: [{ type: 'text', text: node.value }],
        id: generateId(),
      }

    default:
      return null
  }
}

function transformListItem(node: { children: RootContent[] }): ListItemNode {
  return {
    children: transformChildren(node.children as RootContent[]),
  }
}

function transformInlineNodes(nodes: PhrasingContent[]): InlineNode[] {
  const result: InlineNode[] = []
  for (const node of nodes) {
    const inline = transformInline(node)
    if (inline) result.push(inline)
  }
  return result
}

function transformInline(node: PhrasingContent): InlineNode | null {
  switch (node.type) {
    case 'text':
      return { type: 'text', text: node.value }

    case 'strong':
      return { type: 'bold', children: transformInlineNodes(node.children) }

    case 'emphasis':
      return { type: 'italic', children: transformInlineNodes(node.children) }

    case 'delete':
      return { type: 'strikethrough', children: transformInlineNodes(node.children) }

    case 'inlineCode':
      return { type: 'code', text: node.value }

    case 'link':
      return {
        type: 'link',
        href: node.url,
        children: transformInlineNodes(node.children),
      }

    case 'break':
      return { type: 'line-break' }

    case 'image':
      // Inline images treated as text for now
      return { type: 'text', text: node.alt ?? '' }

    default:
      return null
  }
}
