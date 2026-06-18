import * as vscode from 'vscode';
import { ChangeCommandArgs } from '../types';
import { ChangeTracker } from '../core/ChangeTracker';

/**
 * AcceptChange command handler.
 *
 * Accepts a single ChangeBlock:
 *   1. Takes the current document text as the new baseline.
 *   2. Removes ALL pending changes (they are implicitly accepted as part of snapshot).
 *   3. Fires change listeners → decorations & CodeLens refresh.
 */
export async function acceptChange(
  tracker: ChangeTracker,
  args: ChangeCommandArgs | vscode.Uri | undefined
): Promise<void> {
  if (!args) {
    vscode.window.showWarningMessage('ChangeMaster: No change block specified.');
    return;
  }

  // When called from command palette / keybinding without args, args may be a Uri
  if (args instanceof vscode.Uri) {
    tracker.acceptAll(args);
    vscode.window.setStatusBarMessage('$(check) ChangeMaster: All changes accepted.', 3000);
    return;
  }

  const cmdArgs = args as ChangeCommandArgs;
  if (!cmdArgs.uri || !cmdArgs.blockId) {
    vscode.window.showWarningMessage('ChangeMaster: Invalid command arguments.');
    return;
  }

  tracker.acceptChange(cmdArgs);
  vscode.window.setStatusBarMessage('$(check) ChangeMaster: Change accepted.', 2500);
}

/**
 * AcceptAll command handler.
 */
export function acceptAll(
  tracker: ChangeTracker,
  uri: vscode.Uri | undefined
): void {
  const target = uri ?? vscode.window.activeTextEditor?.document.uri;
  if (!target) {
    vscode.window.showWarningMessage('ChangeMaster: No active document.');
    return;
  }

  tracker.acceptAll(target);
  vscode.window.setStatusBarMessage('$(check-all) ChangeMaster: All changes accepted.', 3000);
}
