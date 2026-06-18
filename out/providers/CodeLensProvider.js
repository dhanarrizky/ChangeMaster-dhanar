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
exports.CodeLensProvider = void 0;
const vscode = __importStar(require("vscode"));
const types_1 = require("../types");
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
class CodeLensProvider {
    constructor(tracker) {
        this._onDidChangeCodeLenses = new vscode.EventEmitter();
        this.onDidChangeCodeLenses = this._onDidChangeCodeLenses.event;
        this.blockCache = new Map();
        tracker.onChangesUpdated((uri, blocks) => {
            this.blockCache.set(uri.toString(), blocks);
            this._onDidChangeCodeLenses.fire();
        });
    }
    // ─── CodeLensProvider impl ──────────────────────────────────────────────────
    provideCodeLenses(document, _token) {
        const config = vscode.workspace.getConfiguration('changemaster');
        if (!config.get('showCodeLens', true)) {
            return [];
        }
        const blocks = this.blockCache.get(document.uri.toString()) ?? [];
        if (blocks.length === 0) {
            return [];
        }
        const lenses = [];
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
            const typeBadge = block.type === types_1.ChangeType.Added ? '➕ Added'
                : block.type === types_1.ChangeType.Deleted ? '➖ Deleted'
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
    dispose() {
        this._onDidChangeCodeLenses.dispose();
    }
}
exports.CodeLensProvider = CodeLensProvider;
//# sourceMappingURL=CodeLensProvider.js.map