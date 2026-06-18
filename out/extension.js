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
exports.activate = activate;
exports.deactivate = deactivate;
const vscode = __importStar(require("vscode"));
const ChangeTracker_1 = require("./core/ChangeTracker");
const DecorationProvider_1 = require("./providers/DecorationProvider");
const CodeLensProvider_1 = require("./providers/CodeLensProvider");
const ChangeExplorerProvider_1 = require("./providers/ChangeExplorerProvider");
const AcceptChange_1 = require("./commands/AcceptChange");
const RejectChange_1 = require("./commands/RejectChange");
/** Index for prev/next navigation within a document's pending changes */
let navIndex = -1;
// ─── Toolbar status bar items ─────────────────────────────────────────────────
let sbAccept;
let sbReject;
let sbPrev;
let sbNext;
let sbStatus; // the original tracking indicator
// ─── Activation ──────────────────────────────────────────────────────────────
function activate(context) {
    console.log('[ChangeMaster] Extension activating…');
    const tracker = new ChangeTracker_1.ChangeTracker();
    const decorations = new DecorationProvider_1.DecorationProvider(tracker);
    const codeLens = new CodeLensProvider_1.CodeLensProvider(tracker);
    const explorer = new ChangeExplorerProvider_1.ChangeExplorerProvider(tracker);
    // ── Changes Explorer sidebar ──────────────────────────────────────────────
    const treeView = vscode.window.createTreeView('changemaster.changesExplorer', {
        treeDataProvider: explorer,
        showCollapseAll: true,
    });
    // ── Toolbar: 4 status-bar "buttons" at bottom-left ───────────────────────
    // Styled to mimic the Antigravity accept/reject/navigate bar.
    // Priority numbers keep them left-most and grouped together.
    sbAccept = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, 1002);
    sbAccept.command = 'changemaster.acceptAtCursor';
    sbAccept.text = '$(check) Accept Changes';
    sbAccept.tooltip = 'Accept the change at cursor  (Ctrl+↵)';
    sbAccept.backgroundColor = new vscode.ThemeColor('statusBarItem.warningBackground');
    sbAccept.color = new vscode.ThemeColor('statusBarItem.warningForeground');
    sbReject = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, 1001);
    sbReject.command = 'changemaster.rejectAtCursor';
    sbReject.text = '$(x) Reject';
    sbReject.tooltip = 'Reject the change at cursor  (Ctrl+←)';
    sbPrev = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, 1000);
    sbPrev.command = 'changemaster.navigatePrev';
    sbPrev.text = '$(arrow-up)';
    sbPrev.tooltip = 'Previous change  (Alt+[)';
    sbNext = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, 999);
    sbNext.command = 'changemaster.navigateNext';
    sbNext.text = '$(arrow-down)';
    sbNext.tooltip = 'Next change  (Alt+])';
    // ── Tracking indicator (right side) ──────────────────────────────────────
    sbStatus = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 100);
    sbStatus.command = 'changemaster.toggleTracking';
    updateStatusBar(tracker);
    sbStatus.show();
    // ── Listen for change updates ─────────────────────────────────────────────
    tracker.onChangesUpdated((uri, blocks) => {
        const activeUri = vscode.window.activeTextEditor?.document.uri;
        if (activeUri?.toString() === uri.toString()) {
            const hasPending = blocks.length > 0;
            vscode.commands.executeCommand('setContext', 'changemaster.hasPendingChanges', hasPending);
            updateStatusBar(tracker, blocks.length);
            showToolbar(hasPending);
            navIndex = hasPending ? 0 : -1;
        }
        // Tree badge
        const total = explorer.getTotalChanges();
        treeView.badge = total > 0 ? { value: total, tooltip: `${total} pending changes` } : undefined;
    });
    // ── Active editor switch ──────────────────────────────────────────────────
    const editorSub = vscode.window.onDidChangeActiveTextEditor(editor => {
        if (editor) {
            const blocks = tracker.getPendingChanges(editor.document.uri);
            const has = blocks.length > 0;
            vscode.commands.executeCommand('setContext', 'changemaster.hasPendingChanges', has);
            updateStatusBar(tracker, blocks.length);
            showToolbar(has);
            navIndex = has ? 0 : -1;
        }
        else {
            showToolbar(false);
        }
    });
    // ── CodeLens ──────────────────────────────────────────────────────────────
    const codeLensReg = vscode.languages.registerCodeLensProvider({ scheme: 'file' }, codeLens);
    // ── Initial state ─────────────────────────────────────────────────────────
    vscode.commands.executeCommand('setContext', 'changemaster.hasPendingChanges', false);
    vscode.commands.executeCommand('setContext', 'changemaster.isTrackingEnabled', true);
    showToolbar(false);
    // ── Commands ──────────────────────────────────────────────────────────────
    const cmds = [
        vscode.commands.registerCommand('changemaster.acceptChange', (args) => (0, AcceptChange_1.acceptChange)(tracker, args)),
        vscode.commands.registerCommand('changemaster.rejectChange', (args) => (0, RejectChange_1.rejectChange)(tracker, args)),
        vscode.commands.registerCommand('changemaster.acceptAll', (uri) => (0, AcceptChange_1.acceptAll)(tracker, uri)),
        vscode.commands.registerCommand('changemaster.rejectAll', (uri) => (0, RejectChange_1.rejectAll)(tracker, uri)),
        // ── Toolbar "Accept current" — finds the block at/nearest the cursor ──
        vscode.commands.registerCommand('changemaster.acceptAtCursor', () => {
            const editor = vscode.window.activeTextEditor;
            if (!editor) {
                return;
            }
            const block = getBlockAtCursor(tracker, editor);
            if (!block) {
                vscode.window.showInformationMessage('ChangeMaster: No pending change at cursor.');
                return;
            }
            tracker.acceptChange({ uri: editor.document.uri, blockId: block.id });
            vscode.window.setStatusBarMessage('$(check) ChangeMaster: Change accepted.', 2000);
        }),
        // ── Toolbar "Reject current" ──────────────────────────────────────────
        vscode.commands.registerCommand('changemaster.rejectAtCursor', async () => {
            const editor = vscode.window.activeTextEditor;
            if (!editor) {
                return;
            }
            const block = getBlockAtCursor(tracker, editor);
            if (!block) {
                vscode.window.showInformationMessage('ChangeMaster: No pending change at cursor.');
                return;
            }
            await tracker.rejectChange({ uri: editor.document.uri, blockId: block.id });
            vscode.window.setStatusBarMessage('$(x) ChangeMaster: Change rejected.', 2000);
        }),
        vscode.commands.registerCommand('changemaster.navigatePrev', () => navigateChange(tracker, -1)),
        vscode.commands.registerCommand('changemaster.navigateNext', () => navigateChange(tracker, +1)),
        vscode.commands.registerCommand('changemaster.navigateToBlock', async (uri, block) => {
            const doc = await vscode.workspace.openTextDocument(uri);
            const editor = await vscode.window.showTextDocument(doc);
            editor.revealRange(block.range, vscode.TextEditorRevealType.InCenterIfOutsideViewport);
            editor.selection = new vscode.Selection(block.range.start, block.range.start);
        }),
        vscode.commands.registerCommand('changemaster.toggleTracking', () => {
            const next = !tracker.isTrackingEnabled();
            tracker.setTrackingEnabled(next);
            vscode.commands.executeCommand('setContext', 'changemaster.isTrackingEnabled', next);
            if (!next) {
                vscode.window.visibleTextEditors.forEach(e => decorations.clearEditor(e));
                vscode.commands.executeCommand('setContext', 'changemaster.hasPendingChanges', false);
                showToolbar(false);
            }
            vscode.window.showInformationMessage(`ChangeMaster: Tracking ${next ? 'enabled ✓' : 'disabled ✗'}`);
            updateStatusBar(tracker);
        }),
        vscode.commands.registerCommand('changemaster.enableTracking', () => {
            tracker.setTrackingEnabled(true);
            vscode.commands.executeCommand('setContext', 'changemaster.isTrackingEnabled', true);
            vscode.window.showInformationMessage('ChangeMaster: Tracking enabled ✓');
            updateStatusBar(tracker);
        }),
        vscode.commands.registerCommand('changemaster.disableTracking', () => {
            tracker.setTrackingEnabled(false);
            vscode.commands.executeCommand('setContext', 'changemaster.isTrackingEnabled', false);
            vscode.window.visibleTextEditors.forEach(e => decorations.clearEditor(e));
            vscode.commands.executeCommand('setContext', 'changemaster.hasPendingChanges', false);
            showToolbar(false);
            vscode.window.showInformationMessage('ChangeMaster: Tracking disabled ✗');
            updateStatusBar(tracker);
        }),
        vscode.commands.registerCommand('changemaster.clearBaseline', () => {
            const uri = vscode.window.activeTextEditor?.document.uri;
            if (!uri) {
                vscode.window.showWarningMessage('ChangeMaster: No active editor.');
                return;
            }
            tracker.clearBaseline(uri);
            vscode.commands.executeCommand('setContext', 'changemaster.hasPendingChanges', false);
            showToolbar(false);
            vscode.window.setStatusBarMessage('$(refresh) ChangeMaster: Baseline reset.', 3000);
        }),
        vscode.commands.registerCommand('changemaster.refreshExplorer', () => explorer.refresh()),
    ];
    context.subscriptions.push(tracker, decorations, codeLens, explorer, codeLensReg, treeView, sbAccept, sbReject, sbPrev, sbNext, sbStatus, editorSub, ...cmds);
    const shown = context.globalState.get('changemaster.welcomeShown');
    if (!shown) {
        vscode.window.showInformationMessage('🎉 ChangeMaster is active! Start typing to track changes.', 'Got it');
        context.globalState.update('changemaster.welcomeShown', true);
    }
    console.log('[ChangeMaster] Extension activated successfully.');
}
function deactivate() {
    console.log('[ChangeMaster] Extension deactivated.');
}
// ─── Toolbar show/hide ────────────────────────────────────────────────────────
function showToolbar(visible) {
    if (visible) {
        sbAccept.show();
        sbReject.show();
        sbPrev.show();
        sbNext.show();
    }
    else {
        sbAccept.hide();
        sbReject.hide();
        sbPrev.hide();
        sbNext.hide();
    }
}
// ─── Get block nearest to cursor ─────────────────────────────────────────────
function getBlockAtCursor(tracker, editor) {
    const blocks = tracker.getPendingChanges(editor.document.uri);
    if (blocks.length === 0) {
        return undefined;
    }
    const cursor = editor.selection.active;
    // Prefer a block whose range contains the cursor
    const exact = blocks.find(b => b.range.contains(cursor));
    if (exact) {
        return exact;
    }
    // Otherwise return the block whose start line is nearest to the cursor
    return blocks.reduce((closest, b) => {
        const dist = Math.abs(b.range.start.line - cursor.line);
        const closestDist = Math.abs(closest.range.start.line - cursor.line);
        return dist < closestDist ? b : closest;
    });
}
// ─── Navigate prev / next ─────────────────────────────────────────────────────
function navigateChange(tracker, direction) {
    const editor = vscode.window.activeTextEditor;
    if (!editor) {
        return;
    }
    const blocks = tracker.getPendingChanges(editor.document.uri);
    if (blocks.length === 0) {
        return;
    }
    navIndex = (navIndex + direction + blocks.length) % blocks.length;
    const target = blocks[navIndex];
    editor.revealRange(target.range, vscode.TextEditorRevealType.InCenterIfOutsideViewport);
    editor.selection = new vscode.Selection(target.range.start, target.range.start);
    vscode.window.setStatusBarMessage(`$(diff) ChangeMaster: Change ${navIndex + 1} / ${blocks.length}`, 2000);
}
// ─── Status bar (tracking indicator) ─────────────────────────────────────────
function updateStatusBar(tracker, pendingCount = 0) {
    const enabled = tracker.isTrackingEnabled();
    if (!enabled) {
        sbStatus.text = '$(circle-slash) ChangeMaster: OFF';
        sbStatus.tooltip = 'Click to enable tracking';
        sbStatus.color = new vscode.ThemeColor('statusBarItem.warningForeground');
    }
    else if (pendingCount > 0) {
        sbStatus.text = `$(diff) ChangeMaster: ${pendingCount} pending`;
        sbStatus.tooltip = `${pendingCount} change(s). Click to toggle.`;
        sbStatus.color = new vscode.ThemeColor('charts.yellow');
    }
    else {
        sbStatus.text = '$(pass) ChangeMaster: Active';
        sbStatus.tooltip = 'No pending changes. Click to disable.';
        sbStatus.color = new vscode.ThemeColor('charts.green');
    }
}
//# sourceMappingURL=extension.js.map