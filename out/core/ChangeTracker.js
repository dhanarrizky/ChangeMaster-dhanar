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
exports.ChangeTracker = void 0;
const vscode = __importStar(require("vscode"));
const DiffEngine_1 = require("./DiffEngine");
/**
 * ChangeTracker
 *
 * Central state manager for the extension.
 * - Maintains DocumentState per open document (Map<string, DocumentState>)
 * - Subscribes to VS Code events
 * - Debounces keystroke events (200ms default)
 * - Delegates diff computation to DiffEngine
 * - Notifies registered listeners (Decoration/CodeLens providers) on changes
 */
class ChangeTracker {
    constructor() {
        this.states = new Map();
        this.diffEngine = new DiffEngine_1.DiffEngine();
        this.listeners = [];
        this.disposables = [];
        this.trackingEnabled = true;
        // Listen to document changes
        this.disposables.push(vscode.workspace.onDidChangeTextDocument(e => this.onDocumentChanged(e)));
        // Clean up state when a document is closed
        this.disposables.push(vscode.workspace.onDidCloseTextDocument(doc => {
            const key = doc.uri.toString();
            const state = this.states.get(key);
            if (state?.debounceTimer !== undefined) {
                clearTimeout(state.debounceTimer);
            }
            this.states.delete(key);
        }));
        // When the active editor changes, initialise state for the new document
        this.disposables.push(vscode.window.onDidChangeActiveTextEditor(editor => {
            if (editor) {
                this.ensureState(editor.document);
            }
        }));
        // Initialise state for already-open editors
        vscode.window.visibleTextEditors.forEach(e => this.ensureState(e.document));
    }
    // ─── Public API ─────────────────────────────────────────────────────────────
    /** Register a listener that fires whenever change blocks are updated */
    onChangesUpdated(listener) {
        this.listeners.push(listener);
    }
    /** Get current pending changes for a document */
    getPendingChanges(uri) {
        return this.states.get(uri.toString())?.pendingChanges ?? [];
    }
    /** Check whether there are any pending changes */
    hasPendingChanges(uri) {
        return this.getPendingChanges(uri).length > 0;
    }
    /** Accept a single change block — patches only that block into the baseline */
    acceptChange(args) {
        const editor = this.findEditor(args.uri);
        if (!editor) {
            return;
        }
        const state = this.states.get(args.uri.toString());
        if (!state) {
            return;
        }
        const block = state.pendingChanges.find(b => b.id === args.blockId);
        if (!block) {
            return;
        }
        // ── Surgical baseline patch ───────────────────────────────────────────────
        // Apply ONLY this block's change into the baseline string.
        // Other blocks still compare against the original (pre-change) baseline text
        // for their own portions → they remain as pending changes.
        //
        // Before: baseline = "...OLD_B1...OLD_B2...OLD_B3..."
        // Accept B2: baseline = "...OLD_B1...NEW_B2...OLD_B3..."
        // Re-diff → B1 and B3 still show as pending; B2 disappears.
        state.baseline =
            state.baseline.slice(0, block.baselineStart) +
                block.modifiedText +
                state.baseline.slice(block.baselineEnd);
        // Remove only the accepted block; others remain pending
        state.pendingChanges = state.pendingChanges.filter(b => b.id !== args.blockId);
        // Re-diff to recalculate remaining blocks against the updated baseline
        // (offsets of other blocks may have shifted due to length difference)
        this.recompute(args.uri, state, editor.document);
    }
    /** Accept ALL pending changes for a document */
    acceptAll(uri) {
        const editor = this.findEditor(uri);
        if (!editor) {
            return;
        }
        const state = this.states.get(uri.toString());
        if (!state) {
            return;
        }
        state.baseline = editor.document.getText();
        state.pendingChanges = [];
        this.notifyListeners(uri, []);
    }
    /** Reject a single change block — rolls back that block's text only */
    async rejectChange(args) {
        const editor = this.findEditor(args.uri);
        if (!editor) {
            return;
        }
        const state = this.states.get(args.uri.toString());
        if (!state) {
            return;
        }
        const block = state.pendingChanges.find(b => b.id === args.blockId);
        if (!block) {
            return;
        }
        const edit = new vscode.WorkspaceEdit();
        edit.replace(args.uri, block.range, block.originalText);
        // VS Code integrates this into the undo stack automatically
        await vscode.workspace.applyEdit(edit);
        // onDidChangeTextDocument will fire → recompute diffs automatically
    }
    /** Reject ALL pending changes */
    async rejectAll(uri) {
        const editor = this.findEditor(uri);
        if (!editor) {
            return;
        }
        const state = this.states.get(uri.toString());
        if (!state) {
            return;
        }
        if (state.pendingChanges.length === 0) {
            return;
        }
        // Apply all rejections as a single WorkspaceEdit (batched)
        const edit = new vscode.WorkspaceEdit();
        // Sort blocks in reverse order so ranges don't shift after each replacement
        const sorted = [...state.pendingChanges].sort((a, b) => b.range.start.compareTo(a.range.start));
        for (const block of sorted) {
            edit.replace(uri, block.range, block.originalText);
        }
        await vscode.workspace.applyEdit(edit);
        // onDidChangeTextDocument will fire → recompute diffs automatically
    }
    /** Set the current document content as the new baseline (manual reset) */
    clearBaseline(uri) {
        const editor = this.findEditor(uri);
        if (!editor) {
            return;
        }
        const state = this.ensureState(editor.document);
        state.baseline = editor.document.getText();
        state.pendingChanges = [];
        this.notifyListeners(uri, []);
    }
    /** Toggle tracking on/off globally */
    setTrackingEnabled(enabled) {
        this.trackingEnabled = enabled;
        if (!enabled) {
            // Clear all decorations / codelens
            for (const [uriStr, state] of this.states) {
                state.pendingChanges = [];
                if (state.debounceTimer !== undefined) {
                    clearTimeout(state.debounceTimer);
                    state.debounceTimer = undefined;
                }
                this.notifyListeners(vscode.Uri.parse(uriStr), []);
            }
        }
    }
    isTrackingEnabled() {
        return this.trackingEnabled;
    }
    // ─── Internal ────────────────────────────────────────────────────────────────
    onDocumentChanged(event) {
        if (!this.trackingEnabled) {
            return;
        }
        if (event.contentChanges.length === 0) {
            return;
        }
        // Only process the active editor's document for performance
        const activeDoc = vscode.window.activeTextEditor?.document;
        if (!activeDoc || activeDoc.uri.toString() !== event.document.uri.toString()) {
            return;
        }
        const state = this.ensureState(event.document);
        const uri = event.document.uri;
        // Debounce
        if (state.debounceTimer !== undefined) {
            clearTimeout(state.debounceTimer);
        }
        const debounceMs = vscode.workspace
            .getConfiguration('changemaster')
            .get('debounceMs', 200);
        state.debounceTimer = setTimeout(() => {
            state.debounceTimer = undefined;
            this.recompute(uri, state, event.document);
        }, debounceMs);
    }
    recompute(uri, state, document) {
        const current = document.getText();
        const blocks = this.diffEngine.computeBlocks(state.baseline, current, document);
        state.pendingChanges = blocks;
        this.notifyListeners(uri, blocks);
    }
    notifyListeners(uri, blocks) {
        for (const listener of this.listeners) {
            listener(uri, blocks);
        }
    }
    ensureState(document) {
        const key = document.uri.toString();
        if (!this.states.has(key)) {
            this.states.set(key, {
                baseline: document.getText(),
                pendingChanges: [],
                isTracking: true,
                debounceTimer: undefined,
            });
        }
        return this.states.get(key);
    }
    findEditor(uri) {
        return vscode.window.visibleTextEditors.find(e => e.document.uri.toString() === uri.toString());
    }
    dispose() {
        for (const state of this.states.values()) {
            if (state.debounceTimer !== undefined) {
                clearTimeout(state.debounceTimer);
            }
        }
        this.states.clear();
        this.disposables.forEach(d => d.dispose());
    }
}
exports.ChangeTracker = ChangeTracker;
//# sourceMappingURL=ChangeTracker.js.map