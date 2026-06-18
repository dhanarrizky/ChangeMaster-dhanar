import * as vscode from 'vscode';
import { ChangeBlock, ChangeType } from '../types';
import { ChangeTracker } from '../core/ChangeTracker';

/**
 * CodeLensProvider
 *
 * Per-block CodeLens:
 *   [ ✓ Accept ]  — blue-style (uses $(check) icon)
 *   [ ✗ Reject ]  — red-style  (uses $(close) icon)
 *   [ ✏️ Modified / ➕ Added / ➖ Deleted ] — type badge
 *
 * Summary lenses at file top:
 *   ✓ Accept All (N)   ✗ Reject All
 */
export class CodeLensProvider
  implements vscode.CodeLensProvider, vscode.Disposable {
  private readonly _onDidChangeCodeLenses = new vscode.EventEmitter<void>();
  public readonly onDidChangeCodeLenses = this._onDidChangeCodeLenses.event;

  private readonly blockCache = new Map<string, ChangeBlock[]>();

  constructor(tracker: ChangeTracker) {
    tracker.onChangesUpdated((uri, blocks) => {
      this.blockCache.set(uri.toString(), blocks);
      this._onDidChangeCodeLenses.fire();
    });
  }

  // ─── CodeLensProvider impl ──────────────────────────────────────────────────

  public provideCodeLenses(
    document: vscode.TextDocument,
    _token: vscode.CancellationToken
  ): vscode.CodeLens[] {
    const config = vscode.workspace.getConfiguration('changemaster');
    if (!config.get<boolean>('showCodeLens', true)) { return []; }

    const blocks = this.blockCache.get(document.uri.toString()) ?? [];
    if (blocks.length === 0) { return []; }

    const lenses: vscode.CodeLens[] = [];

    // ── File-level summary ──────────────────────────────────────────────────
    const topRange = new vscode.Range(0, 0, 0, 0);

    lenses.push(new vscode.CodeLens(topRange, {
      title: `$(check-all) Accept All  (${blocks.length})`,
      tooltip: `Accept all ${blocks.length} pending change(s) in this file`,
      command: 'changemaster.acceptAll',
      arguments: [document.uri],
    }));

    lenses.push(new vscode.CodeLens(topRange, {
      title: `$(discard) Reject All`,
      tooltip: 'Revert all changes back to the baseline',
      command: 'changemaster.rejectAll',
      arguments: [document.uri],
    }));

    // ── Per-block lenses (each block = 1 changed line) ────────────────────
    for (const block of blocks) {
      const lensRange = new vscode.Range(block.range.start.line, 0, block.range.start.line, 0);

      const typeBadge =
        block.type === ChangeType.Added ? '➕ Added'
          : block.type === ChangeType.Deleted ? '➖ Deleted'
            : '✏️ Modified';

      // Type badge (non-clickable)
      lenses.push(new vscode.CodeLens(lensRange, {
        title: typeBadge,
        tooltip: `Change id: ${block.id}`,
        command: '',
      }));

      // ✓ Accept button
      lenses.push(new vscode.CodeLens(lensRange, {
        title: `$(check) Accept`,
        tooltip: 'Accept — new code becomes the baseline',
        command: 'changemaster.acceptChange',
        arguments: [{ uri: document.uri, blockId: block.id }],
      }));

      // ✗ Reject button
      lenses.push(new vscode.CodeLens(lensRange, {
        title: `$(close) Reject`,
        tooltip: 'Reject — restores original line (Ctrl+Z compatible)',
        command: 'changemaster.rejectChange',
        arguments: [{ uri: document.uri, blockId: block.id }],
      }));
    }

    return lenses;
  }

  // ─── Dispose ────────────────────────────────────────────────────────────────

  public dispose(): void {
    this._onDidChangeCodeLenses.dispose();
  }
}
