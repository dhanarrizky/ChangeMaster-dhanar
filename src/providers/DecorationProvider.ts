import * as vscode from 'vscode';
import { ChangeBlock, ChangeType } from '../types';
import { ChangeTracker } from '../core/ChangeTracker';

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
export class DecorationProvider implements vscode.Disposable {

  // Green whole-line for Added
  private readonly addedType: vscode.TextEditorDecorationType;
  // Green whole-line for Modified new content
  private readonly modifiedNewType: vscode.TextEditorDecorationType;
  // Invisible base type; real styling comes from per-range renderOptions.before
  private readonly ghostType: vscode.TextEditorDecorationType;

  constructor(tracker: ChangeTracker) {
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

  private applyDecorations(uri: vscode.Uri, blocks: ChangeBlock[]): void {
    vscode.window.visibleTextEditors
      .filter(e => e.document.uri.toString() === uri.toString())
      .forEach(e => this.applyForEditor(e, blocks));
  }

  private applyForEditor(editor: vscode.TextEditor, blocks: ChangeBlock[]): void {
    const addedOpts:   vscode.DecorationOptions[] = [];
    const modNewOpts:  vscode.DecorationOptions[] = [];
    const ghostOpts:   vscode.DecorationOptions[] = [];

    for (const block of blocks) {
      const hover = this.buildHover(block);

      if (block.type === ChangeType.Added) {
        // ＋ Green whole lines
        addedOpts.push({ range: block.range, hoverMessage: hover });

      } else if (block.type === ChangeType.Deleted) {
        // − Ghost old code before the deletion point (red inline)
        ghostOpts.push({
          range: new vscode.Range(block.range.start, block.range.start),
          hoverMessage: hover,
          renderOptions: {
            before: this.redGhostStyle(block.originalText),
          },
        });

      } else {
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

    editor.setDecorations(this.addedType,      addedOpts);
    editor.setDecorations(this.modifiedNewType, modNewOpts);
    editor.setDecorations(this.ghostType,       ghostOpts);
  }

  // ─── Ghost style (old code shown inline in red) ─────────────────────────────

  private redGhostStyle(originalText: string): vscode.ThemableDecorationAttachmentRenderOptions {
    const label = this.formatGhost(originalText);
    return {
      contentText: label,
      color:           'rgba(255, 110, 110, 1)',
      backgroundColor: 'rgba(210, 40, 40, 0.18)',
      fontStyle:       'italic',
      border:          '1px solid rgba(210, 40, 40, 0.35)',
      margin:          '0 6px 0 0',
      // Small monospace feel
      textDecoration:  'none; font-size: 0.9em; font-family: monospace;',
    };
  }

  /** Collapse the old text to a single readable line, prefix with − */
  private formatGhost(text: string): string {
    const oneLine = text.replace(/\r?\n/g, ' ↵ ').trimEnd();
    const maxLen  = 90;
    return '− ' + (oneLine.length > maxLen ? oneLine.slice(0, maxLen) + '…' : oneLine);
  }

  // ─── Hover message (git-like diff panel) ────────────────────────────────────

  private buildHover(block: ChangeBlock): vscode.MarkdownString {
    const typeLabel =
      block.type === ChangeType.Added    ? '➕ Added'
      : block.type === ChangeType.Deleted ? '➖ Deleted'
      :                                    '✏️ Modified';

    const md = new vscode.MarkdownString(undefined, true);
    md.isTrusted = true;
    md.supportThemeIcons = true;

    md.appendMarkdown(`**ChangeMaster** — ${typeLabel}\n\n`);

    if (block.type !== ChangeType.Added && block.originalText) {
      md.appendMarkdown('**Before `−`**\n');
      md.appendCodeblock(block.originalText.slice(0, 400));
    }
    if (block.type !== ChangeType.Deleted && block.modifiedText) {
      md.appendMarkdown('**After `+`**\n');
      md.appendCodeblock(block.modifiedText.slice(0, 400));
    }

    // Inline command links as "buttons"
    const acceptArg = encodeURIComponent(JSON.stringify({ uri: block.id, blockId: block.id }));
    const rejectArg = encodeURIComponent(JSON.stringify({ uri: block.id, blockId: block.id }));
    md.appendMarkdown(
      `\n---\n` +
      `[$(check) **Accept**](command:changemaster.acceptChange?${acceptArg} "Accept this change")` +
      `　` +
      `[$(x) **Reject**](command:changemaster.rejectChange?${rejectArg} "Reject & restore original")`
    );

    return md;
  }

  // ─── Public helpers ─────────────────────────────────────────────────────────

  public clearEditor(editor: vscode.TextEditor): void {
    editor.setDecorations(this.addedType,      []);
    editor.setDecorations(this.modifiedNewType, []);
    editor.setDecorations(this.ghostType,       []);
  }

  public dispose(): void {
    this.addedType.dispose();
    this.modifiedNewType.dispose();
    this.ghostType.dispose();
  }
}
