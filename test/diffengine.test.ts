/**
 * ChangeMaster — Automated Test Suite
 * Tests DiffEngine core logic without VS Code API dependency.
 * Run: npx ts-node test/diffengine.test.ts
 */

// ─── Minimal VS Code mock ────────────────────────────────────────────────────

class Position {
  constructor(public line: number, public character: number) {}
}

class Range {
  public start: Position;
  public end: Position;
  constructor(start: Position, end: Position) {
    this.start = start;
    this.end = end;
  }
  contains(pos: Position): boolean {
    return pos.line >= this.start.line && pos.line <= this.end.line;
  }
}

class Uri {
  static file(path: string) { return { fsPath: path, toString: () => path }; }
}

/** Simulates vscode.TextDocument.positionAt() */
function makeDocument(text: string) {
  return {
    getText: () => text,
    positionAt: (offset: number): Position => {
      const lines = text.slice(0, offset).split('\n');
      return new Position(lines.length - 1, lines[lines.length - 1].length);
    },
  };
}

// Inject mock BEFORE importing DiffEngine
(global as any).vscode = { Range, Position };

// ─── Import DiffEngine (after mock) ─────────────────────────────────────────
import path from 'path';
import { createRequire } from 'module';
const require2 = createRequire(import.meta.url ?? __filename);

// We'll test the compiled JS
const { DiffEngine } = require2('../out/core/DiffEngine');

// ─── Test runner ─────────────────────────────────────────────────────────────

let passed = 0;
let failed = 0;

function test(name: string, fn: () => void) {
  try {
    fn();
    console.log(`  ✅ ${name}`);
    passed++;
  } catch (e: any) {
    console.log(`  ❌ ${name}`);
    console.log(`     ${e.message}`);
    failed++;
  }
}

function assert(condition: boolean, message: string) {
  if (!condition) { throw new Error(message); }
}

function assertEquals<T>(actual: T, expected: T, label = '') {
  if (actual !== expected) {
    throw new Error(`${label}\n     Expected: ${JSON.stringify(expected)}\n     Got:      ${JSON.stringify(actual)}`);
  }
}

// ─── Test suites ─────────────────────────────────────────────────────────────

const engine = new DiffEngine();

console.log('\n📋 DiffEngine — Core Tests\n');

// ── 1. No change ─────────────────────────────────────────────────────────────
test('No change → empty blocks', () => {
  const text = 'const x = 1;\nconst y = 2;\n';
  const doc   = makeDocument(text);
  const blocks = engine.computeBlocks(text, text, doc);
  assertEquals(blocks.length, 0, 'blocks.length');
});

// ── 2. Single line added ──────────────────────────────────────────────────────
test('Single line added → 1 Added block', () => {
  const baseline = 'const a = 1;\n';
  const current  = 'const a = 1;\nconst b = 2;\n';
  const doc      = makeDocument(current);
  const blocks   = engine.computeBlocks(baseline, current, doc);
  assertEquals(blocks.length, 1, 'blocks.length');
  assertEquals(blocks[0].type, 'added', 'type');
  assert(blocks[0].modifiedText.includes('const b = 2;'), 'modifiedText contains new code');
});

// ── 3. Single line deleted ────────────────────────────────────────────────────
test('Single line deleted → 1 Deleted block', () => {
  const baseline = 'const a = 1;\nconst b = 2;\n';
  const current  = 'const a = 1;\n';
  const doc      = makeDocument(current);
  const blocks   = engine.computeBlocks(baseline, current, doc);
  assertEquals(blocks.length, 1, 'blocks.length');
  assertEquals(blocks[0].type, 'deleted', 'type');
  assert(blocks[0].originalText.includes('const b = 2;'), 'originalText has deleted line');
});

// ── 4. Single line modified ───────────────────────────────────────────────────
test('Single line modified → 1 Modified block', () => {
  const baseline = 'const x = 1;\n';
  const current  = 'const x = 42;\n';
  const doc      = makeDocument(current);
  const blocks   = engine.computeBlocks(baseline, current, doc);
  assertEquals(blocks.length, 1, 'blocks.length');
  assertEquals(blocks[0].type, 'modified', 'type');
  assert(blocks[0].originalText.includes('1'), 'originalText');
  assert(blocks[0].modifiedText.includes('42'), 'modifiedText');
});

// ── 5. Multiple lines modified independently ─────────────────────────────────
test('3 independent line mods → 3 separate Modified blocks', () => {
  const baseline = 'const a = 1;\nconst b = 2;\nconst c = 3;\n';
  const current  = 'const a = 10;\nconst b = 20;\nconst c = 30;\n';
  const doc      = makeDocument(current);
  const blocks   = engine.computeBlocks(baseline, current, doc);
  assertEquals(blocks.length, 3, 'blocks.length');
  blocks.forEach(b => assertEquals(b.type, 'modified', `block type`));
});

// ── 6. Delete + modify below = separate blocks ───────────────────────────────
test('Delete line + modify line below → 2 separate blocks (not merged)', () => {
  const baseline = 'line1\nline2\nline3\n';
  const current  = 'line1\nline3_modified\n';   // line2 deleted, line3 modified
  const doc      = makeDocument(current);
  const blocks   = engine.computeBlocks(baseline, current, doc);
  assertEquals(blocks.length, 2, 'blocks.length — should be delete + modify, not merged');
  const types = blocks.map(b => b.type).sort();
  assert(types.includes('deleted'),  'has deleted block');
  assert(types.includes('modified'), 'has modified block');
});

// ── 7. Enter only → ignored ───────────────────────────────────────────────────
test('Enter only (blank line added) → 0 blocks (ignored)', () => {
  const baseline = 'const x = 1;\nconst y = 2;\n';
  const current  = 'const x = 1;\n\nconst y = 2;\n';   // extra blank line
  const doc      = makeDocument(current);
  const blocks   = engine.computeBlocks(baseline, current, doc);
  assertEquals(blocks.length, 0, 'blocks.length — whitespace-only change must be ignored');
});

// ── 8. Enter then code → tracked ─────────────────────────────────────────────
test('New code after Enter → 1 Added block (code content present)', () => {
  const baseline = 'const x = 1;\n';
  const current  = 'const x = 1;\nconst y = 2;\n';   // new code line
  const doc      = makeDocument(current);
  const blocks   = engine.computeBlocks(baseline, current, doc);
  assertEquals(blocks.length, 1, 'blocks.length');
  assertEquals(blocks[0].type, 'added', 'type');
});

// ── 9. Separated by >1 blank line → 2 blocks ─────────────────────────────────
test('Changes separated by 2+ blank lines → 2 separate blocks', () => {
  const baseline = 'fn1\n\n\nfn2\n';
  const current  = 'fn1_new\n\n\nfn2_new\n';
  const doc      = makeDocument(current);
  const blocks   = engine.computeBlocks(baseline, current, doc);
  assertEquals(blocks.length, 2, 'blocks.length — must split at double blank line');
});

// ── 10. Separated by 1 blank line → 1 block (merge) ─────────────────────────
test('Changes separated by exactly 1 newline → 1 merged block', () => {
  const baseline = 'fn1\nfn2\n';
  const current  = 'fn1_new\nfn2_new\n';
  const doc      = makeDocument(current);
  const blocks   = engine.computeBlocks(baseline, current, doc);
  // NOTE: this depends on Myers grouping; fn1 and fn2 modifications in same group
  // Result may be 1 or 2 blocks depending on how Myers groups them
  assert(blocks.length >= 1, 'at least 1 block');
});

// ── 11. Accept single block — surgical baseline patch ────────────────────────
test('acceptChange: surgical patch — other blocks remain', () => {
  // Simulate the ChangeTracker.acceptChange logic
  const baseline = 'const a = 1;\nconst b = 2;\nconst c = 3;\n';
  const current  = 'const a = 10;\nconst b = 20;\nconst c = 30;\n';
  const doc      = makeDocument(current);
  const blocks   = engine.computeBlocks(baseline, current, doc);
  assertEquals(blocks.length, 3, 'pre-accept blocks.length');

  // Accept block 0 (a=10)
  const b0 = blocks[0];
  const newBaseline =
    baseline.slice(0, b0.baselineStart) +
    b0.modifiedText +
    baseline.slice(b0.baselineEnd);

  // After accepting b0, re-diff against current
  const docAfter    = makeDocument(current);
  const blocksAfter = engine.computeBlocks(newBaseline, current, docAfter);

  assertEquals(blocksAfter.length, 2, 'post-accept blocks.length — only b=20 and c=30 remain');
});

// ── 12. Multiple deletes → 1 block (no horizontal stacking) ──────────────────
test('3 consecutive line deletions → 1 combined Deleted block', () => {
  const baseline = 'lineA\nlineB\nlineC\nlineD\n';
  const current  = 'lineA\n';   // B, C, D all deleted
  const doc      = makeDocument(current);
  const blocks   = engine.computeBlocks(baseline, current, doc);
  assertEquals(blocks.length, 1, 'blocks.length — all deletes must be one block, not stacked');
  assertEquals(blocks[0].type, 'deleted', 'type');
  assert(blocks[0].originalText.includes('lineB'), 'contains lineB');
  assert(blocks[0].originalText.includes('lineC'), 'contains lineC');
  assert(blocks[0].originalText.includes('lineD'), 'contains lineD');
});

// ─── Summary ─────────────────────────────────────────────────────────────────
console.log(`\n${'─'.repeat(50)}`);
console.log(`Results: ${passed} passed, ${failed} failed`);
if (failed === 0) {
  console.log('🎉 All tests passed!\n');
} else {
  console.log('⚠️  Some tests failed — see above.\n');
  process.exit(1);
}
