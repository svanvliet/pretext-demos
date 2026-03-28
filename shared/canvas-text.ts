/**
 * Canvas text rendering helpers — render pretext layout results to canvas.
 */
import {
  prepare,
  prepareWithSegments,
  layout,
  layoutWithLines,
  layoutNextLine,
  type PreparedText,
  type PreparedTextWithSegments,
  type LayoutLine,
} from '@chenglou/pretext'

/**
 * Render an array of LayoutLine objects to a canvas context.
 */
export function renderLinesToCanvas(
  ctx: CanvasRenderingContext2D,
  lines: LayoutLine[],
  options: {
    x: number
    y: number
    lineHeight: number
    font: string
    color?: string
    align?: 'left' | 'center' | 'right'
    maxWidth?: number
  }
): void {
  const { x, y, lineHeight, font, color = '#1e1a18', align = 'left', maxWidth } = options

  ctx.save()
  ctx.font = font
  ctx.fillStyle = color
  ctx.textBaseline = 'top'

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!
    let lx = x
    if (align === 'center' && maxWidth !== undefined) {
      lx = x + (maxWidth - line.width) / 2
    } else if (align === 'right' && maxWidth !== undefined) {
      lx = x + maxWidth - line.width
    }
    ctx.fillText(line.text, lx, y + i * lineHeight)
  }

  ctx.restore()
}

/**
 * High-level: prepare text, lay it out, render to canvas. Returns dimensions.
 */
export function renderParagraphToCanvas(
  ctx: CanvasRenderingContext2D,
  text: string,
  options: {
    x: number
    y: number
    maxWidth: number
    lineHeight: number
    font: string
    color?: string
    align?: 'left' | 'center' | 'right'
  }
): { height: number; lineCount: number } {
  const { x, y, maxWidth, lineHeight, font, color, align } = options

  const prepared = prepareWithSegments(text, font)
  const result = layoutWithLines(prepared, maxWidth, lineHeight)

  renderLinesToCanvas(ctx, result.lines, { x, y, lineHeight, font, color, align, maxWidth })

  return { height: result.height, lineCount: result.lineCount }
}

/**
 * Render text flowing around an obstacle using layoutNextLine with variable widths.
 */
export function renderTextAroundObstacle(
  ctx: CanvasRenderingContext2D,
  prepared: PreparedTextWithSegments,
  options: {
    x: number
    y: number
    lineHeight: number
    font: string
    color?: string
    getLineWidth: (lineY: number) => { offset: number; width: number }
  }
): { height: number; lineCount: number } {
  const { x, y, lineHeight, font, color = '#1e1a18', getLineWidth } = options

  ctx.save()
  ctx.font = font
  ctx.fillStyle = color
  ctx.textBaseline = 'top'

  let cursor = { segmentIndex: 0, graphemeIndex: 0 }
  let lineIndex = 0

  while (true) {
    const lineY = y + lineIndex * lineHeight
    const { offset, width } = getLineWidth(lineY)
    const line = layoutNextLine(prepared, cursor, width)
    if (line === null) break
    ctx.fillText(line.text, x + offset, lineY)
    cursor = line.end
    lineIndex++
  }

  ctx.restore()

  return { height: lineIndex * lineHeight, lineCount: lineIndex }
}

/**
 * Pure measurement — no rendering.
 */
export function measureParagraphHeight(
  text: string,
  font: string,
  maxWidth: number,
  lineHeight: number
): { height: number; lineCount: number } {
  const prepared = prepare(text, font)
  return layout(prepared, maxWidth, lineHeight)
}

export { prepare, prepareWithSegments, layout, layoutWithLines, layoutNextLine }
export type { PreparedText, PreparedTextWithSegments, LayoutLine }
