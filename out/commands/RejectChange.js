"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.rejectChange = rejectChange;
exports.rejectAll = rejectAll;
const vscode = __importStar(require("vscode"));
/**
 * RejectChange command handler.
 *
 * Rejects a single ChangeBlock:
 *   1. Builds a WorkspaceEdit replacing block.range with block.originalText.
 *   2. Applies the edit — VS Code integrates it into the undo stack.
 *   3. onDidChangeTextDocument fires → ChangeTracker recomputes diffs.
 */
async function rejectChange(tracker, args) {
    if (!args) {
        vscode.window.showWarningMessage('ChangeMaster: No change block specified.');
        return;
    }
    if (args instanceof vscode.Uri) {
        await tracker.rejectAll(args);
        vscode.window.setStatusBarMessage('$(discard) ChangeMaster: All changes rejected.', 3000);
        return;
    }
    const cmdArgs = args;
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
async function rejectAll(tracker, uri) {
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
    if (answer !== 'Yes, reject all') {
        return;
    }
    await tracker.rejectAll(target);
    vscode.window.setStatusBarMessage('$(discard) ChangeMaster: All changes rejected.', 3000);
}
//# sourceMappingURL=RejectChange.js.map