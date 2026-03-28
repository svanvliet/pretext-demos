/**
 * Markdown Serializer — DocNode[] → Markdown string
 */
import type { BlockNode, InlineNode, ListItemNode } from './types.ts'

export function serializeMarkdown(doc: BlockNode[]): string {
  return doc.map(serializeBlock).join('\n\n')
}

function serializeBlock(node: BlockNode): string {
  switch (node.type) {
    case 'heading': {
      const prefix = '#'.repeat(node.level)
      return `${prefix} ${serializeInline(node.children)}`
    }

    case 'paragraph':
      return serializeInline(node.children)

    case 'blockquote':
      return node.children
        .map(serializeBlock)
        .join('\n\n')
        .split('\n')
        .map(line => `> ${line}`)
        .join('\n')

    case 'bullet-list':
      return node.items.map(item => serializeListItem(item, '- ')).join('\n')

    case 'ordered-list':
      return node.items
        .map((item, i) => serializeListItem(item, `${node.start + i}. `))
        .join('\n')

    case 'code-block': {
      const lang = node.language ? node.language : ''
      return `\`\`\`${lang}\n${node.content}\n\`\`\``
    }

    case 'horizontal-rule':
      return '---'

    case 'image': {
      const title = node.title ? ` "${node.title}"` : ''
      return `![${node.alt}](${node.src}${title})`
    }
  }
}

function serializeListItem(item: ListItemNode, prefix: string): string {
  const content = item.children.map(serializeBlock).join('\n\n')
  const lines = content.split('\n')
  const indent = ' '.repeat(prefix.length)
  return lines
    .map((line, i) => (i === 0 ? `${prefix}${line}` : `${indent}${line}`))
    .join('\n')
}

function serializeInline(nodes: InlineNode[]): string {
  return nodes.map(serializeInlineNode).join('')
}

function serializeInlineNode(node: InlineNode): string {
  switch (node.type) {
    case 'text':
      return node.text

    case 'bold':
      return `**${serializeInline(node.children)}**`

    case 'italic':
      return `*${serializeInline(node.children)}*`

    case 'strikethrough':
      return `~~${serializeInline(node.children)}~~`

    case 'code':
      return `\`${node.text}\``

    case 'link':
      return `[${serializeInline(node.children)}](${node.href})`

    case 'line-break':
      return '  \n'
  }
}
