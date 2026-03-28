/**
 * Undo/Redo History — command-pattern stack with time-based grouping.
 */
import type { BlockNode, CursorPosition, SelectionRange } from './types.ts'

export type HistoryEntry = {
  doc: BlockNode[]
  cursor: CursorPosition
  selection: SelectionRange | null
  timestamp: number
}

export class History {
  private undoStack: HistoryEntry[] = []
  private redoStack: HistoryEntry[] = []
  private groupTimeout: number

  constructor(groupTimeout = 500) {
    this.groupTimeout = groupTimeout
  }

  push(entry: HistoryEntry, forceNewGroup = false): void {
    const last = this.undoStack[this.undoStack.length - 1]

    if (!forceNewGroup && last && entry.timestamp - last.timestamp < this.groupTimeout) {
      // Merge into current group — update the latest entry
      this.undoStack[this.undoStack.length - 1] = entry
    } else {
      this.undoStack.push(entry)
    }

    // Any new change clears the redo stack
    this.redoStack.length = 0
  }

  undo(currentState: HistoryEntry): HistoryEntry | null {
    const entry = this.undoStack.pop()
    if (!entry) return null

    // Push current state onto redo stack
    this.redoStack.push(currentState)
    return entry
  }

  redo(currentState: HistoryEntry): HistoryEntry | null {
    const entry = this.redoStack.pop()
    if (!entry) return null

    // Push current state onto undo stack
    this.undoStack.push(currentState)
    return entry
  }

  canUndo(): boolean {
    return this.undoStack.length > 0
  }

  canRedo(): boolean {
    return this.redoStack.length > 0
  }

  clear(): void {
    this.undoStack.length = 0
    this.redoStack.length = 0
  }
}
