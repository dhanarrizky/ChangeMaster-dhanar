import * as vscode from 'vscode';
import { ChangeCommandArgs } from '../types';
import { ChangeTracker } from '../core/ChangeTracker';

/**
 * RejectChange command handler.
 *
 * Rejects a single ChangeBlock:
 *   1. Builds a WorkspaceEdit replacing block.range with block.originalText.
 *   2. Applies the edit — VS Code integrates it into the undo stack.
 *   3. onDidChangeTextDocument fires → ChangeTracker recomputes diffs.
 */
export async function rejectChange(
  tracker: ChangeTracker,
  args: ChangeCommandArgs | vscode.Uri | undefined
): Promise<void> {
  if (!args) {
    vscode.window.showWarningMessage('ChangeMaster: No change block specified.');
    return;
  }

  if (args instanceof vscode.Uri) {
    await tracker.rejectAll(args);
    vscode.window.setStatusBarMessage('$(discard) ChangeMaster: All changes rejected.', 3000);
    return;
  }

  const cmdArgs = args as ChangeCommandArgs;
  if (!cmdArgs.uri || !cmdArgs.blockId) {
    vscode.window.showWarningMessage('ChangeMaster: Invalid command arguments.');
    return;
  }

  await tracker.rejectChange(cmdArgs);
  vscode.window.setStatusBarMessage('$(discard) ChangeMaster: Change rejected.', 2500);
}

/**
 * RejectAll command handler.
 */
export async function rejectAll(
  tracker: ChangeTracker,
  uri: vscode.Uri | undefined
): Promise<void> {
  const target = uri ?? vscode.window.activeTextEditor?.document.uri;
  if (!target) {
    vscode.window.showWarningMessage('ChangeMaster: No active document.');
    return;
  }

  if (!tracker.hasPendingChanges(target)) {
    vscode.window.showInformationMessage('ChangeMaster: No pending changes to reject.');
    return;
  }

  const answer = await vscode.window.showQuickPick(['Yes, reject all', 'Cancel'], {
    placeHolder: 'Reject all changes and restore original content?',
  });

  if (answer !== 'Yes, reject all') { return; }

  await tracker.rejectAll(target);
  vscode.window.setStatusBarMessage('$(discard) ChangeMaster: All changes rejected.', 3000);
}
