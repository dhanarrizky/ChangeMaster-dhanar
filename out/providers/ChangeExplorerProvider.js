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
exports.ChangeExplorerProvider = exports.BlockItem = exports.FileItem = void 0;
const vscode = __importStar(require("vscode"));
const path = __importStar(require("path"));
const types_1 = require("../types");
// ─── Tree item kinds ─────────────────────────────────────────────────────────
/** Root node: one per file that has pending changes */
class FileItem extends vscode.TreeItem {
    constructor(uri, blocks) {
        super(path.basename(uri.fsPath), vscode.TreeItemCollapsibleState.Expanded);
        this.uri = uri;
        this.blocks = blocks;
        this.description = `${blocks.length} change${blocks.length > 1 ? 's' : ''}`;
        this.tooltip = uri.fsPath;
        this.resourceUri = uri;
        this.iconPath = new vscode.ThemeIcon('file');
        this.contextValue = 'changemasterFile';
    }
}
exports.FileItem = FileItem;
/** Leaf node: one per ChangeBlock */
class BlockItem extends vscode.TreeItem {
    constructor(block, uri) {
        const lineNo = block.range.start.line + 1;
        const icon = block.type === types_1.ChangeType.Added ? '$(diff-added)'
            : block.type === types_1.ChangeType.Deleted ? '$(diff-removed)'
                : '$(diff-modified)';
        const preview = (block.modifiedText || block.originalText).replace(/\r?\n/g, ' ').trim().slice(0, 60);
        super(`${icon} Line ${lineNo}: ${preview}`, vscode.TreeItemCollapsibleState.None);
        this.block = block;
        this.uri = uri;
        this.tooltip = `${block.type} — line ${lineNo}`;
        this.description = block.type;
        this.iconPath = block.type === types_1.ChangeType.Added ? new vscode.ThemeIcon('diff-added', new vscode.ThemeColor('charts.green'))
            : block.type === types_1.ChangeType.Deleted ? new vscode.ThemeIcon('diff-removed', new vscode.ThemeColor('charts.red'))
                : new vscode.ThemeIcon('diff-modified', new vscode.ThemeColor('charts.yellow'));
        this.contextValue = 'changemasterBlock';
        // Click → navigate to the block in the editor
        this.command = {
            command: 'changemaster.navigateToBlock',
            title: 'Go to change',
            arguments: [uri, block],
        };
    }
}
exports.BlockItem = BlockItem;
// ─── Provider ────────────────────────────────────────────────────────────────
class ChangeExplorerProvider {
    constructor(tracker) {
        this._onDidChangeTreeData = new vscode.EventEmitter();
        this.onDidChangeTreeData = this._onDidChangeTreeData.event;
        /** uri.toString() → blocks */
        this.fileMap = new Map();
        tracker.onChangesUpdated((uri, blocks) => {
            const key = uri.toString();
            if (blocks.length === 0) {
                this.fileMap.delete(key);
            }
            else {
                this.fileMap.set(key, { uri, blocks });
            }
            this._onDidChangeTreeData.fire();
        });
    }
    // ─── TreeDataProvider ───────────────────────────────────────────────────────
    getTreeItem(element) {
        return element;
    }
    getChildren(element) {
        if (!element) {
            // Root: list of files with pending changes
            if (this.fileMap.size === 0) {
                return [];
            }
            return [...this.fileMap.values()]
                .map(({ uri, blocks }) => new FileItem(uri, blocks));
        }
        if (element instanceof FileItem) {
            return element.blocks.map(b => new BlockItem(b, element.uri));
        }
        return [];
    }
    refresh() {
        this._onDidChangeTreeData.fire();
    }
    getTotalChanges() {
        let total = 0;
        for (const { blocks } of this.fileMap.values()) {
            total += blocks.length;
        }
        return total;
    }
    dispose() {
        this._onDidChangeTreeData.dispose();
    }
}
exports.ChangeExplorerProvider = ChangeExplorerProvider;
//# sourceMappingURL=ChangeExplorerProvider.js.map