import * as vscode from 'vscode';

// ─── Change Types ───────────────────────────────────────────────────────────

export enum ChangeType {
  Added    = 'added',
  Deleted  = 'deleted',
  Modified = 'modified',
}

// ─── Diff Operation (raw Myers output) ──────────────────────────────────────

export type DiffOpKind = 'equal' | 'insert' | 'delete';

export interface DiffOp {
  kind: DiffOpKind;
  text: string;
  /** character offset in the baseline string */
  baselineOffset: number;
  /** character offset in the current (modified) string */
  currentOffset: number;
}

// ─── Change Block (grouped, displayable) ────────────────────────────────────

export interface ChangeBlock {
  /** Stable unique identifier for this block */
  id: string;
  type: ChangeType;
  /**
   * Range in the CURRENT document where the change is visible.
   * For deleted-only blocks this is a zero-length range at the insertion point.
   */
  range: vscode.Range;
  /** Original text from the baseline (what existed before) */
  originalText: string;
  /** Modified text in the current document */
  modifiedText: string;
  /** Character offset in baseline where block starts */
  baselineStart: number;
  /** Character offset in baseline where block ends */
  baselineEnd: number;
  /** Character offset in current document where block starts */
  currentStart: number;
  /** Character offset in current document where block ends */
  currentEnd: number;
}

// ─── Per-Document State ──────────────────────────────────────────────────────

export interface DocumentState {
  /** The last accepted full document content (used as diff base) */
  baseline: string;
  /** All pending (not yet accepted/rejected) change blocks */
  pendingChanges: ChangeBlock[];
  /** Whether tracking is currently active for this document */
  isTracking: boolean;
  /** Handle for the debounce timer */
  debounceTimer: ReturnType<typeof setTimeout> | undefined;
}

// ─── Command Arguments ───────────────────────────────────────────────────────

export interface ChangeCommandArgs {
  uri: vscode.Uri;
  blockId: string;
}
