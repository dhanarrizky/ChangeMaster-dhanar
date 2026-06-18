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
exports.DecorationProvider = void 0;
const vscode = __importStar(require("vscode"));
const types_1 = require("../types");
/**
 * DecorationProvider — Git-like inline diff visualization.
 *
 * Added    → green whole-line background  (+)
 * Deleted  → red ghost "−" before the insertion point
 * Modified → red ghost "−" old code before the line + green new code background
 *
 * The "old code" is injected via DecorationOptions.renderOptions.before
 * so we only need ONE static type for ghost text; styling is per-range.
 */
class DecorationProvider {
    constructor(tracker) {
        this.addedType = vscode.window.createTextEditorDecorationType({
            isWholeLine: true,
            backgroundColor: 'rgba(40, 180, 70, 0.18)',
            borderStyle: 'none none none solid',
            borderWidth: '0 0 0 3px',
            borderColor: 'rgba(40, 200, 80, 0.9)',
            overviewRulerColor: 'rgba(40, 200, 80, 1)',
            overviewRulerLane: vscode.OverviewRulerLane.Full,
            gutterIconPath: undefined,
        });
        this.modifiedNewType = vscode.window.createTextEditorDecorationType({
            isWholeLine: true,
            backgroundColor: 'rgba(40, 180, 70, 0.15)',
            borderStyle: 'none none none solid',
            borderWidth: '0 0 0 3px',
            borderColor: 'rgba(40, 200, 80, 0.9)',
            overviewRulerColor: 'rgba(220, 170, 0, 1)',
            overviewRulerLane: vscode.OverviewRulerLane.Full,
        });
        // Ghost type: no built-in style; all styling via per-range renderOptions
        this.ghostType = vscode.window.createTextEditorDecorationType({
            isWholeLine: false,
        });
        tracker.onChangesUpdated((uri, blocks) => this.applyDecorations(uri, blocks));
    }
    // ─── Apply ──────────────────────────────────────────────────────────────────
    applyDecorations(uri, blocks) {
        vscode.window.visibleTextEditors
            .filter(e => e.document.uri.toString() === uri.toString())
            .forEach(e => this.applyForEditor(e, blocks));
    }
    applyForEditor(editor, blocks) {
        const addedOpts = [];
        const modNewOpts = [];
        const ghostOpts = [];
        for (const block of blocks) {
            const hover = this.buildHover(block);
            if (block.type === types_1.ChangeType.Added) {
                // ＋ Green whole lines
                addedOpts.push({ range: block.range, hoverMessage: hover });
            }
            else if (block.type === types_1.ChangeType.Deleted) {
                // − Ghost old code before the deletion point (red inline)
                ghostOpts.push({
                    range: new vscode.Range(block.range.start, block.range.start),
                    hoverMessage: hover,
                    renderOptions: {
                        before: this.redGhostStyle(block.originalText),
                    },
                });
            }
            else {
                // Modified: ghost old code (red) + green new lines
                ghostOpts.push({
                    range: new vscode.Range(block.range.start, block.range.start),
                    hoverMessage: hover,
                    renderOptions: {
                        before: this.redGhostStyle(block.originalText),
                    },
                });
                modNewOpts.push({ range: block.range, hoverMessage: hover });
            }
        }
        editor.setDecorations(this.addedType, addedOpts);
        editor.setDecorations(this.modifiedNewType, modNewOpts);
        editor.setDecorations(this.ghostType, ghostOpts);
    }
    // ─── Ghost style (old code shown inline in red) ─────────────────────────────
    redGhostStyle(originalText) {
        const label = this.formatGhost(originalText);
        return {
            contentText: label,
            color: 'rgba(255, 110, 110, 1)',
            backgroundColor: 'rgba(210, 40, 40, 0.18)',
            fontStyle: 'italic',
            border: '1px solid rgba(210, 40, 40, 0.35)',
            margin: '0 6px 0 0',
            // Small monospace feel
            textDecoration: 'none; font-size: 0.9em; font-family: monospace;',
        };
    }
    /** Collapse the old text to a single readable line, prefix with − */
    formatGhost(text) {
        const oneLine = text.replace(/\r?\n/g, ' ↵ ').trimEnd();
        const maxLen = 90;
        return '− ' + (oneLine.length > maxLen ? oneLine.slice(0, maxLen) + '…' : oneLine);
    }
    // ─── Hover message (git-like diff panel) ────────────────────────────────────
    buildHover(block) {
        const typeLabel = block.type === types_1.ChangeType.Added ? '➕ Added'
            : block.type === types_1.ChangeType.Deleted ? '➖ Deleted'
                : '✏️ Modified';
        const md = new vscode.MarkdownString(undefined, true);
        md.isTrusted = true;
        md.supportThemeIcons = true;
        md.appendMarkdown(`**ChangeMaster** — ${typeLabel}\n\n`);
        if (block.type !== types_1.ChangeType.Added && block.originalText) {
            md.appendMarkdown('**Before `−`**\n');
            md.appendCodeblock(block.originalText.slice(0, 400));
        }
        if (block.type !== types_1.ChangeType.Deleted && block.modifiedText) {
            md.appendMarkdown('**After `+`**\n');
            md.appendCodeblock(block.modifiedText.slice(0, 400));
        }
        // Inline command links as "buttons"
        const acceptArg = encodeURIComponent(JSON.stringify({ uri: block.id, blockId: block.id }));
        const rejectArg = encodeURIComponent(JSON.stringify({ uri: block.id, blockId: block.id }));
        md.appendMarkdown(`\n---\n` +
            `[$(check) **Accept**](command:changemaster.acceptChange?${acceptArg} "Accept this change")` +
            `　` +
            `[$(x) **Reject**](command:changemaster.rejectChange?${rejectArg} "Reject & restore original")`);
        return md;
    }
    // ─── Public helpers ─────────────────────────────────────────────────────────
    clearEditor(editor) {
        editor.setDecorations(this.addedType, []);
        editor.setDecorations(this.modifiedNewType, []);
        editor.setDecorations(this.ghostType, []);
    }
    dispose() {
        this.addedType.dispose();
        this.modifiedNewType.dispose();
        this.ghostType.dispose();
    }
}
exports.DecorationProvider = DecorationProvider;
//# sourceMappingURL=DecorationProvider.js.map