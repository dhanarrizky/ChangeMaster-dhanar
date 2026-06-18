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
exports.DiffEngine = void 0;
const vscode = __importStar(require("vscode"));
const types_1 = require("../types");
/**
 * DiffEngine
 *
 * Implements the Myers diff algorithm on full document text strings,
 * then groups raw diff ops into ChangeBlock regions with VS Code Ranges.
 *
 * Performance target: < 20ms per edit on typical source files.
 */
class DiffEngine {
    // ─── Public API ────────────────────────────────────────────────────────────
    /**
     * Compute the list of ChangeBlocks between `baseline` and `current`.
     * @param baseline The last accepted document content.
     * @param current  The current (live) document content.
     * @param document The VS Code document used for offset→Position conversion.
     */
    computeBlocks(baseline, current, document) {
        if (baseline === current) {
            return [];
        }
        const ops = this.myersDiff(baseline, current);
        const rawGroups = this.groupOps(ops);
        // Split each group into per-line sub-groups so Accept/Reject is per line
        const lineGroups = this.splitGroupsByLine(rawGroups);
        return lineGroups
            .map(group => this.buildChangeBlock(group, baseline, current, document))
            .filter((b) => b !== null)
            // Ignore changes that are purely whitespace/newlines (e.g. pressing Enter)
            .filter(b => !this.isWhitespaceOnlyChange(b));
    }
    // ─── Myers Diff ─────────────────────────────────────────────────────────────
    /**
     * Myers O(ND) diff on two strings treated as arrays of lines.
     * Line-level is fast and sufficient — individual line changes are
     * further refined in buildChangeBlock().
     */
    myersDiff(a, b) {
        const aLines = this.splitLines(a);
        const bLines = this.splitLines(b);
        const n = aLines.length;
        const m = bLines.length;
        const max = n + m;
        if (max === 0) {
            return [];
        }
        // v[k] = furthest x reached on diagonal k
        const v = new Array(2 * max + 1).fill(0);
        const trace = [];
        outer: for (let d = 0; d <= max; d++) {
            trace.push([...v]);
            for (let k = -d; k <= d; k += 2) {
                const ki = k + max;
                let x;
                if (k === -d || (k !== d && v[ki - 1] < v[ki + 1])) {
                    x = v[ki + 1]; // move down
                }
                else {
                    x = v[ki - 1] + 1; // move right
                }
                let y = x - k;
                while (x < n && y < m && aLines[x] === bLines[y]) {
                    x++;
                    y++;
                }
                v[ki] = x;
                if (x >= n && y >= m) {
                    break outer;
                }
            }
        }
        return this.backtrack(trace, aLines, bLines, a, b, max);
    }
    backtrack(trace, aLines, bLines, a, b, max) {
        const ops = [];
        let x = aLines.length;
        let y = bLines.length;
        const aOffsets = this.lineOffsets(a, aLines);
        const bOffsets = this.lineOffsets(b, bLines);
        for (let d = trace.length - 1; d > 0; d--) {
            const v = trace[d];
            const k = x - y;
            const ki = k + max;
            let prevK;
            if (k === -d || (k !== d && v[ki - 1] < v[ki + 1])) {
                prevK = k + 1;
            }
            else {
                prevK = k - 1;
            }
            const prevX = trace[d][prevK + max];
            const prevY = prevX - prevK;
            // Diagonal moves: anything from (x,y) back to the point after the insertion/deletion
            while (x > prevX && y > prevY) {
                // If x == prevX or y == prevY, we hit the insertion/deletion point
                if (x === prevX || y === prevY)
                    break;
                x--;
                y--;
                ops.unshift({
                    kind: 'equal',
                    text: aLines[x],
                    baselineOffset: aOffsets[x],
                    currentOffset: bOffsets[y],
                });
            }
            // Now we are at the point immediately after the insertion/deletion
            if (x > prevX) {
                // We must have moved right -> deletion from a
                x--;
                ops.unshift({
                    kind: 'delete',
                    text: aLines[x],
                    baselineOffset: aOffsets[x],
                    currentOffset: bOffsets[y],
                });
            }
            else if (y > prevY) {
                // We must have moved down -> insertion into b
                y--;
                ops.unshift({
                    kind: 'insert',
                    text: bLines[y],
                    baselineOffset: aOffsets[x],
                    currentOffset: bOffsets[y],
                });
            }
        }
        // For d=0, we are at the initial common prefix
        while (x > 0 && y > 0) {
            x--;
            y--;
            ops.unshift({
                kind: 'equal',
                text: aLines[x],
                baselineOffset: aOffsets[x],
                currentOffset: bOffsets[y],
            });
        }
        return ops;
    }
    // ─── Group ops into contiguous change regions ───────────────────────────────
    /**
     * Groups consecutive non-equal ops into ChangeBlock candidates.
     *
     * Split rules (equal op causes split when):
     *   1. The equal text contains actual code content (non-whitespace)
     *      → the changes are separated by original/unchanged code = different blocks.
     *   2. The equal text has more than 1 newline (i.e. ≥ 1 blank line between changes)
     *      → user pressed Enter more than once = different blocks.
     *
     * Merge rule (equal op does NOT cause split when):
     *   - The equal text is purely whitespace with at most 1 newline (a single Enter)
     *     → the two change regions are on adjacent lines = same block.
     */
    groupOps(ops) {
        const groups = [];
        let current = [];
        // Buffer of equal ops accumulated since last non-equal op.
        // We hold them tentatively — if the next op is non-equal AND we shouldn't
        // split, we absorb the buffer back into the current group.
        let equalBuffer = [];
        for (const op of ops) {
            if (op.kind === 'equal') {
                equalBuffer.push(op);
            }
            else {
                // Non-equal op: decide what to do with the pending equalBuffer
                if (equalBuffer.length > 0 && current.length > 0) {
                    const combinedText = equalBuffer.map(e => e.text).join('');
                    if (this.shouldSplitOnEqual(combinedText)) {
                        // Flush current group and start fresh
                        groups.push(current);
                        current = [];
                    }
                    // Either way, the equal buffer is consumed (not added to any group)
                    equalBuffer = [];
                }
                else {
                    equalBuffer = [];
                }
                current.push(op);
            }
        }
        // Flush any remaining change ops (trailing equal ops are discarded)
        if (current.length > 0) {
            groups.push(current);
        }
        return groups;
    }
    /**
     * Determines whether an equal (unchanged) segment should split two
     * adjacent change groups into separate blocks.
     *
     * @param text The concatenated text of the equal ops between two change regions.
     * @returns true  → force a new block (split)
     *          false → keep in the same block (merge)
     */
    shouldSplitOnEqual(text) {
        // Rule 1: actual code content (non-whitespace) → always split
        if (text.trim().length > 0) {
            return true;
        }
        // Rule 2: purely whitespace — split only if more than 1 newline
        // (i.e. there is at least one blank line between the changes)
        const newlineCount = (text.match(/\n/g) ?? []).length;
        return newlineCount > 1;
    }
    /**
     * Splits each group (which may span multiple lines) into per-line sub-groups.
     *
     * Each delete op is paired with its corresponding insert op at the same
     * relative position within the group. Unmatched ops become solo groups.
     * Result: one ChangeBlock per changed line → Accept/Reject is per line.
     */
    splitGroupsByLine(groups) {
        const allSubGroups = [];
        for (const group of groups) {
            const deletes = group.filter(o => o.kind === 'delete');
            const inserts = group.filter(o => o.kind === 'insert');
            // ── Pure additions: one block per added line ────────────────────────────
            if (deletes.length === 0) {
                for (const ins of inserts) {
                    allSubGroups.push([ins]);
                }
                continue;
            }
            // ── Pure deletions: ONE combined block ─────────────────────────────────
            // All deleted lines share the same currentOffset (they all point to the
            // same position in the current doc) → splitting would stack ghost
            // decorations horizontally. Keep them together as one Deleted block.
            if (inserts.length === 0) {
                allSubGroups.push([...deletes]);
                continue;
            }
            // ── Mixed (Modified): pair each insert with its matching delete ─────────
            // Match by baselineOffset: insert at baselineOffset X replaces the delete
            // that was also at baselineOffset X.      // ── Mixed (Modified): pair inserts and deletes sequentially ─────────────
            // Since they are in the same contiguous group (no unchanged lines between them),
            // pairing them top-to-bottom makes visual sense.
            const usedDelIdx = new Set();
            for (const ins of inserts) {
                // Find first unused delete
                const matchIdx = deletes.findIndex((_, i) => !usedDelIdx.has(i));
                if (matchIdx >= 0) {
                    // Modified: old line → new line
                    allSubGroups.push([deletes[matchIdx], ins]);
                    usedDelIdx.add(matchIdx);
                }
                else {
                    // Insert with no corresponding delete → Added
                    allSubGroups.push([ins]);
                }
            }
            // Remaining unmatched deletes → ONE combined Deleted block
            const remaining = deletes.filter((_, i) => !usedDelIdx.has(i));
            if (remaining.length > 0) {
                allSubGroups.push(remaining);
            }
        }
        // Sort by position in current document for stable top-to-bottom rendering
        allSubGroups.sort((a, b) => {
            const off = (ops) => ops.find(o => o.kind === 'insert')?.currentOffset ?? ops[0].currentOffset;
            return off(a) - off(b);
        });
        return allSubGroups;
    }
    /**
     * Returns true if the change block is purely whitespace/newline.
     *
     * Rules:
     *   - If BOTH sides (original and modified) are blank after trim → ignore.
     *     Example: user pressed Enter on an empty line, or deleted a blank line.
     *   - If EITHER side has real non-whitespace code content → track it.
     *     Example: typing `const x = 1;` after pressing Enter → tracked.
     *
     * This means:
     *   Enter on empty line     → ignored  ✓
     *   Delete blank line       → ignored  ✓
     *   Enter inside code line  → tracked  ✓  (restructures the code)
     *   Type code on new line   → tracked  ✓
     */
    isWhitespaceOnlyChange(block) {
        const origHasCode = block.originalText.trim().length > 0;
        const modHasCode = block.modifiedText.trim().length > 0;
        // Ignore only when NEITHER side has real code content
        return !origHasCode && !modHasCode;
    }
    // ─── Build ChangeBlock from a group of non-equal ops ───────────────────────
    buildChangeBlock(group, baseline, current, document) {
        if (group.length === 0) {
            return null;
        }
        const deletes = group.filter(o => o.kind === 'delete');
        const inserts = group.filter(o => o.kind === 'insert');
        // Determine character extents in baseline
        const baselineStart = group.find(o => o.kind === 'delete')?.baselineOffset
            ?? group[0].baselineOffset;
        let baselineEnd = baselineStart;
        for (const op of deletes) {
            baselineEnd = Math.max(baselineEnd, op.baselineOffset + op.text.length);
        }
        // Determine character extents in current document
        const currentStart = group.find(o => o.kind === 'insert')?.currentOffset
            ?? group[0].currentOffset;
        let currentEnd = currentStart;
        for (const op of inserts) {
            currentEnd = Math.max(currentEnd, op.currentOffset + op.text.length);
        }
        const originalText = baseline.slice(baselineStart, baselineEnd);
        const modifiedText = current.slice(currentStart, currentEnd);
        // Determine change type
        let type;
        if (deletes.length > 0 && inserts.length > 0) {
            type = types_1.ChangeType.Modified;
        }
        else if (inserts.length > 0) {
            type = types_1.ChangeType.Added;
        }
        else {
            type = types_1.ChangeType.Deleted;
        }
        // Build VS Code range in the CURRENT document
        const rangeStart = document.positionAt(currentStart);
        const rangeEnd = document.positionAt(currentEnd);
        const range = new vscode.Range(rangeStart, rangeEnd);
        return {
            id: this.generateId(),
            type,
            range,
            originalText,
            modifiedText,
            baselineStart,
            baselineEnd,
            currentStart,
            currentEnd,
        };
    }
    // ─── Helpers ────────────────────────────────────────────────────────────────
    /** Split text into lines, keeping the newline character attached */
    splitLines(text) {
        const lines = [];
        let start = 0;
        for (let i = 0; i < text.length; i++) {
            if (text[i] === '\n') {
                lines.push(text.slice(start, i + 1));
                start = i + 1;
            }
        }
        if (start < text.length) {
            lines.push(text.slice(start));
        }
        return lines;
    }
    /** Build a cumulative offset array: aOffsets[i] = char offset of line i */
    lineOffsets(text, lines) {
        const offsets = [];
        let pos = 0;
        for (const line of lines) {
            offsets.push(pos);
            pos += line.length;
        }
        // Sentinel for end-of-document insertions
        offsets.push(text.length);
        return offsets;
    }
    /** Generate a short unique id */
    generateId() {
        return `cm_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
    }
}
exports.DiffEngine = DiffEngine;
//# sourceMappingURL=DiffEngine.js.map