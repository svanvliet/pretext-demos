/**
 * SourceView — Raw Markdown editing pane with line numbers.
 */
import { EditorState } from '../core/state.ts'

export class SourceView {
  element: HTMLElement

  private textarea: HTMLTextAreaElement
  private linesGutter: HTMLElement
  private state: EditorState
  private isUpdatingFromDoc = false
  private debounceTimer: ReturnType<typeof setTimeout> | null = null

  constructor(state: EditorState) {
    this.state = state

    this.element = document.createElement('div')
    this.element.className = 'ed-source'

    this.linesGutter = document.createElement('div')
    this.linesGutter.className = 'ed-source-lines'
    this.linesGutter.setAttribute('aria-hidden', 'true')

    this.textarea = document.createElement('textarea')
    this.textarea.className = 'ed-source-textarea'
    this.textarea.spellcheck = false
    this.textarea.autocapitalize = 'off'
    this.textarea.setAttribute('autocorrect', 'off')
    this.textarea.wrap = 'off'

    this.element.appendChild(this.linesGutter)
    this.element.appendChild(this.textarea)

    this.injectStyles()
    this.setContent(state.getMarkdown())
    this.updateLineNumbers()
    this.bindEvents()
  }

  setContent(markdown: string): void {
    this.textarea.value = markdown
    this.updateLineNumbers()
  }

  getContent(): string {
    return this.textarea.value
  }

  focus(): void {
    this.textarea.focus()
  }

  // ── Private ──

  private bindEvents(): void {
    this.textarea.addEventListener('input', () => {
      this.updateLineNumbers()
      this.scheduleSync()
    })

    this.textarea.addEventListener('scroll', () => {
      this.linesGutter.scrollTop = this.textarea.scrollTop
    })

    this.state.on('doc-change', () => {
      if (this.isUpdatingFromDoc) return
      this.setContent(this.state.getMarkdown())
    })
  }

  private scheduleSync(): void {
    if (this.debounceTimer !== null) {
      clearTimeout(this.debounceTimer)
    }
    this.debounceTimer = setTimeout(() => {
      this.debounceTimer = null
      this.isUpdatingFromDoc = true
      this.state.setMarkdown(this.textarea.value)
      this.isUpdatingFromDoc = false
    }, 500)
  }

  private updateLineNumbers(): void {
    const lineCount = this.textarea.value.split('\n').length
    const existing = this.linesGutter.children.length

    if (existing === lineCount) return

    // Rebuild gutter when line count changes
    const frag = document.createDocumentFragment()
    for (let i = 1; i <= lineCount; i++) {
      const span = document.createElement('span')
      span.className = 'ed-source-line-num'
      span.textContent = String(i)
      frag.appendChild(span)
    }
    this.linesGutter.replaceChildren(frag)
  }

  private injectStyles(): void {
    const id = 'ed-source-styles'
    if (document.getElementById(id)) return

    const style = document.createElement('style')
    style.id = id
    style.textContent = /* css */ `
      .ed-source {
        display: flex;
        height: 100%;
        width: 100%;
        overflow: hidden;
        background: var(--ed-bg, #fff);
        color: var(--ed-fg, #1e1e1e);
        font-family: "SF Mono", ui-monospace, "Cascadia Code", "Fira Code", Menlo, Consolas, monospace;
        font-size: 14px;
        line-height: 1.6;
      }

      .ed-source-lines {
        box-sizing: border-box;
        display: flex;
        flex-direction: column;
        padding: 12px 0;
        min-width: 48px;
        text-align: right;
        color: var(--ed-line-num, #999);
        background: var(--ed-gutter-bg, #f5f5f5);
        border-right: 1px solid var(--ed-border, #e0e0e0);
        overflow: hidden;
        user-select: none;
      }

      .ed-source-line-num {
        display: block;
        padding: 0 10px 0 8px;
        font-variant-numeric: tabular-nums;
      }

      .ed-source-textarea {
        flex: 1;
        box-sizing: border-box;
        margin: 0;
        padding: 12px 16px;
        border: none;
        outline: none;
        resize: none;
        background: transparent;
        color: inherit;
        font: inherit;
        line-height: inherit;
        white-space: pre-wrap;
        overflow-wrap: normal;
        overflow: auto;
        tab-size: 2;
      }
    `
    document.head.appendChild(style)
  }
}
