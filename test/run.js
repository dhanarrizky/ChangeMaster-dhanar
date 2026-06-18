/**
 * Standalone DiffEngine test runner — no VS Code installation needed.
 * Injects a vscode mock via Module._resolveFilename monkey-patch.
 */
'use strict';

const Module = require('module');

// ─── vscode mock (before any require of DiffEngine) ─────────────────────────
class MockPosition {
  constructor(line, character) { this.line = line; this.character = character; }
}
class MockRange {
  constructor(startOrLine, endOrChar, endLine, endChar) {
    if (typeof startOrLine === 'number') {
      this.start = new MockPosition(startOrLine, endOrChar ?? 0);
      this.end   = new MockPosition(endLine ?? startOrLine, endChar ?? 0);
    } else {
      this.start = startOrLine;
      this.end   = endOrChar;
    }
  }
  contains(pos) {
    return pos.line >= this.start.line && pos.line <= this.end.line;
  }
}
const vscodeMock = { Range: MockRange, Position: MockPosition };

// Patch Module._resolveFilename to intercept 'vscode'
const origResolve = Module._resolveFilename.bind(Module);
Module._resolveFilename = function(request, ...args) {
  if (request === 'vscode') { return 'vscode'; }
  return origResolve(request, ...args);
};
// Register the mock in require cache
require.cache['vscode'] = {
  id: 'vscode', filename: 'vscode', loaded: true,
  exports: vscodeMock,
  paths: [], children: [],
};

// ─── Now safe to require DiffEngine ─────────────────────────────────────────
const { DiffEngine } = require('../out/core/DiffEngine');

// ─── Helper: make a minimal TextDocument mock ─────────────────────────────────
function makeDoc(text) {
  return {
    getText: () => text,
    positionAt(offset) {
      const before = text.slice(0, offset);
      const lines  = before.split('\n');
      return new MockPosition(lines.length - 1, lines[lines.length - 1].length);
    },
  };
}

// ─── Test framework ───────────────────────────────────────────────────────────
let pass = 0, fail = 0;
function test(name, fn) {
  try   { fn(); console.log('  ✅', name); pass++; }
  catch(e) { console.log('  ❌', name, '\n    ', e.message); fail++; }
}
function eq(a, b, label='') {
  if (a !== b) throw new Error(`${label}\n       expected: ${JSON.stringify(b)}\n       got:      ${JSON.stringify(a)}`);
}
function ok(cond, msg) { if (!cond) throw new Error(msg); }

const E = new DiffEngine();
console.log('\n📋 ChangeMaster — DiffEngine Test Suite\n');

// ─── T01: Identical content ───────────────────────────────────────────────────
test('T01  No change → 0 blocks', () => {
  const t = 'const x = 1;\nconst y = 2;\n';
  eq(E.computeBlocks(t, t, makeDoc(t)).length, 0, 'count');
});

// ─── T02: Add line ────────────────────────────────────────────────────────────
test('T02  Line added → 1 Added block', () => {
  const bl  = 'const a = 1;\n';
  const cur = 'const a = 1;\nconst b = 2;\n';
  const b   = E.computeBlocks(bl, cur, makeDoc(cur));
  eq(b.length, 1, 'count'); eq(b[0].type, 'added', 'type');
  ok(b[0].modifiedText.trim().includes('b = 2'), 'modifiedText');
});

// ─── T03: Delete line ────────────────────────────────────────────────────────
test('T03  Line deleted → 1 Deleted block', () => {
  const bl  = 'const a = 1;\nconst b = 2;\n';
  const cur = 'const a = 1;\n';
  const b   = E.computeBlocks(bl, cur, makeDoc(cur));
  eq(b.length, 1, 'count'); eq(b[0].type, 'deleted', 'type');
  ok(b[0].originalText.includes('b = 2'), 'originalText');
});

// ─── T04: Modify line ────────────────────────────────────────────────────────
test('T04  Line modified → 1 Modified block', () => {
  const bl  = 'const x = 1;\n';
  const cur = 'const x = 42;\n';
  const b   = E.computeBlocks(bl, cur, makeDoc(cur));
  eq(b.length, 1, 'count'); eq(b[0].type, 'modified', 'type');
  ok(b[0].originalText.includes('= 1'), 'original');
  ok(b[0].modifiedText.includes('= 42'), 'modified');
});

// ─── T05: 3 independent modifications ────────────────────────────────────────
test('T05  3 independent mods → 3 Modified blocks', () => {
  const bl  = 'const a = 1;\nconst b = 2;\nconst c = 3;\n';
  const cur = 'const a = 10;\nconst b = 20;\nconst c = 30;\n';
  const b   = E.computeBlocks(bl, cur, makeDoc(cur));
  eq(b.length, 3, 'count');
  b.forEach((blk,i) => eq(blk.type,'modified',`block[${i}]`));
});

// ─── T06: Delete + modify below = 2 separate blocks ─────────────────────────
test('T06  Delete line + modify below → 2 blocks (not 1)', () => {
  const bl  = 'alpha\nbeta\ngamma\n';
  const cur = 'alpha\ngamma_modified\n';  // beta deleted, gamma modified
  const b   = E.computeBlocks(bl, cur, makeDoc(cur));
  eq(b.length, 2, 'count — delete+modify must be separate');
  const types = b.map(x=>x.type).sort();
  ok(types.includes('deleted'),  'has deleted');
  ok(types.includes('modified'), 'has modified');
});

// ─── T07: Enter only = ignored ────────────────────────────────────────────────
test('T07  Enter only (blank line) → 0 blocks (whitespace ignored)', () => {
  const bl  = 'const x = 1;\nconst y = 2;\n';
  const cur = 'const x = 1;\n\nconst y = 2;\n';
  eq(E.computeBlocks(bl, cur, makeDoc(cur)).length, 0, 'count');
});

// ─── T08: Delete empty line = ignored ────────────────────────────────────────
test('T08  Delete blank line → 0 blocks (whitespace ignored)', () => {
  const bl  = 'code\n\nmore\n';
  const cur = 'code\nmore\n';
  eq(E.computeBlocks(bl, cur, makeDoc(cur)).length, 0, 'count');
});

// ─── T09: Code after Enter = tracked ─────────────────────────────────────────
test('T09  New code typed after Enter → 1 Added block', () => {
  const bl  = 'const x = 1;\n';
  const cur = 'const x = 1;\nconst y = 99;\n';
  const b   = E.computeBlocks(bl, cur, makeDoc(cur));
  eq(b.length, 1, 'count'); eq(b[0].type, 'added', 'type');
});

// ─── T10: 3 consecutive deletes = 1 combined block ───────────────────────────
test('T10  3 consecutive deletes → 1 Deleted block (no horizontal stacking)', () => {
  const bl  = 'lineA\nlineB\nlineC\nlineD\n';
  const cur = 'lineA\n';
  const b   = E.computeBlocks(bl, cur, makeDoc(cur));
  eq(b.length, 1, 'count — must be 1 not 3');
  eq(b[0].type, 'deleted', 'type');
  ok(b[0].originalText.includes('lineB'), 'has lineB');
  ok(b[0].originalText.includes('lineD'), 'has lineD');
});

// ─── T11: >1 blank line = separate blocks ────────────────────────────────────
test('T11  Changes separated by 2+ blank lines → 2 blocks', () => {
  const bl  = 'fn1_old\n\n\nfn2_old\n';
  const cur = 'fn1_new\n\n\nfn2_new\n';
  const b   = E.computeBlocks(bl, cur, makeDoc(cur));
  eq(b.length, 2, 'count — double blank must split');
});

// ─── T12: Surgical accept preserves other blocks ──────────────────────────────
test('T12  Accept block[0] → remaining 2 blocks still pending', () => {
  const bl  = 'const a = 1;\nconst b = 2;\nconst c = 3;\n';
  const cur = 'const a = 10;\nconst b = 20;\nconst c = 30;\n';
  const b   = E.computeBlocks(bl, cur, makeDoc(cur));
  eq(b.length, 3, 'pre-accept');

  const b0 = b[0];  // accept first block
  const newBl = bl.slice(0, b0.baselineStart) + b0.modifiedText + bl.slice(b0.baselineEnd);
  const after = E.computeBlocks(newBl, cur, makeDoc(cur));
  eq(after.length, 2, 'post-accept: 2 blocks remain');
});

// ─── T13: Reject restores clean state ────────────────────────────────────────
test('T13  After reject: diff vs original baseline → 0 blocks', () => {
  const bl  = 'const x = 1;\n';
  const cur = 'const x = 99;\n';
  const b   = E.computeBlocks(bl, cur, makeDoc(cur));
  eq(b.length, 1, 'before reject');
  // Reject = restore originalText → same as baseline
  const restored = bl;
  eq(E.computeBlocks(bl, restored, makeDoc(restored)).length, 0, 'after reject: 0 blocks');
});

// ─── T14: Mixed add+delete+modify in one file ─────────────────────────────────
test('T14  Mixed add+delete+modify → correct block types', () => {
  const bl  = 'lineA\nlineB\nlineC\n';
  const cur = 'lineA\nlineB_modified\nlineC\nlineD_added\n';
  const b   = E.computeBlocks(bl, cur, makeDoc(cur));
  ok(b.length >= 2, `at least 2 blocks (got ${b.length})`);
  const types = b.map(x=>x.type);
  ok(types.includes('modified'), 'has modified');
  ok(types.includes('added'),    'has added');
});

// ─── Summary ─────────────────────────────────────────────────────────────────
console.log(`\n${'─'.repeat(55)}`);
console.log(`Results: ${pass} passed  |  ${fail} failed  |  ${pass+fail} total`);
if (fail === 0) {
  console.log('🎉 ALL TESTS PASSED — ChangeMaster verified!\n');
  process.exit(0);
} else {
  console.log(`⚠️  ${fail} test(s) FAILED — review output above\n`);
  process.exit(1);
}
