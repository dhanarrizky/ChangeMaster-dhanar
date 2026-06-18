import * as vscode from 'vscode';
import * as path from 'path';
import { ChangeBlock, ChangeType } from '../types';
import { ChangeTracker } from '../core/ChangeTracker';

// ─── Tree item kinds ─────────────────────────────────────────────────────────

/** Root node: one per file that has pending changes */
export class FileItem extends vscode.TreeItem {
  constructor(
    public readonly uri: vscode.Uri,
    public readonly blocks: ChangeBlock[]
  ) {
    super(path.basename(uri.fsPath), vscode.TreeItemCollapsibleState.Expanded);
    this.description     = `${blocks.length} change${blocks.length > 1 ? 's' : ''}`;
    this.tooltip         = uri.fsPath;
    this.resourceUri     = uri;
    this.iconPath        = new vscode.ThemeIcon('file');
    this.contextValue    = 'changemasterFile';
  }
}

/** Leaf node: one per ChangeBlock */
export class BlockItem extends vscode.TreeItem {
  constructor(
    public readonly block: ChangeBlock,
    public readonly uri: vscode.Uri
  ) {
    const lineNo = block.range.start.line + 1;
    const icon   = block.type === ChangeType.Added    ? '$(diff-added)'
                 : block.type === ChangeType.Deleted  ? '$(diff-removed)'
                 :                                      '$(diff-modified)';

    const preview =
      (block.modifiedText || block.originalText).replace(/\r?\n/g, ' ').trim().slice(0, 60);

    super(`${icon} Line ${lineNo}: ${preview}`, vscode.TreeItemCollapsibleState.None);

    this.tooltip      = `${block.type} — line ${lineNo}`;
    this.description  = block.type;
    this.iconPath     = block.type === ChangeType.Added   ? new vscode.ThemeIcon('diff-added',    new vscode.ThemeColor('charts.green'))
                      : block.type === ChangeType.Deleted ? new vscode.ThemeIcon('diff-removed',  new vscode.ThemeColor('charts.red'))
                      :                                     new vscode.ThemeIcon('diff-modified',  new vscode.ThemeColor('charts.yellow'));
    this.contextValue = 'changemasterBlock';

    // Click → navigate to the block in the editor
    this.command = {
      command: 'changemaster.navigateToBlock',
      title:   'Go to change',
      arguments: [uri, block],
    };
  }
}

// ─── Provider ────────────────────────────────────────────────────────────────

export class ChangeExplorerProvider
  implements vscode.TreeDataProvider<FileItem | BlockItem>, vscode.Disposable
{
  private readonly _onDidChangeTreeData = new vscode.EventEmitter<void>();
  public readonly onDidChangeTreeData   = this._onDidChangeTreeData.event;

  /** uri.toString() → blocks */
  private readonly fileMap = new Map<string, { uri: vscode.Uri; blocks: ChangeBlock[] }>();

  constructor(tracker: ChangeTracker) {
    tracker.onChangesUpdated((uri, blocks) => {
      const key = uri.toString();
      if (blocks.length === 0) {
        this.fileMap.delete(key);
      } else {
        this.fileMap.set(key, { uri, blocks });
      }
      this._onDidChangeTreeData.fire();
    });
  }

  // ─── TreeDataProvider ───────────────────────────────────────────────────────

  public getTreeItem(element: FileItem | BlockItem): vscode.TreeItem {
    return element;
  }

  public getChildren(element?: FileItem | BlockItem): (FileItem | BlockItem)[] {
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

  public refresh(): void {
    this._onDidChangeTreeData.fire();
  }

  public getTotalChanges(): number {
    let total = 0;
    for (const { blocks } of this.fileMap.values()) {
      total += blocks.length;
    }
    return total;
  }

  public dispose(): void {
    this._onDidChangeTreeData.dispose();
  }
}
