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
exports.acceptChange = acceptChange;
exports.acceptAll = acceptAll;
const vscode = __importStar(require("vscode"));
/**
 * AcceptChange command handler.
 *
 * Accepts a single ChangeBlock:
 *   1. Takes the current document text as the new baseline.
 *   2. Removes ALL pending changes (they are implicitly accepted as part of snapshot).
 *   3. Fires change listeners → decorations & CodeLens refresh.
 */
async function acceptChange(tracker, args) {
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
    const cmdArgs = args;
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
function acceptAll(tracker, uri) {
    const target = uri ?? vscode.window.activeTextEditor?.document.uri;
    if (!target) {
        vscode.window.showWarningMessage('ChangeMaster: No active document.');
        return;
    }
    tracker.acceptAll(target);
    vscode.window.setStatusBarMessage('$(check-all) ChangeMaster: All changes accepted.', 3000);
}
//# sourceMappingURL=AcceptChange.js.map