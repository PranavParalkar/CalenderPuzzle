#!/usr/bin/env node
/**
 * Calendar Puzzle Solver
 * 
 * Finds 8 pentominoes that can solve a 6×6 calendar puzzle for all dates 1–31.
 * 
 * Grid layout:
 *   [ 1] [ 2] [ 3] [ 4] [ 5] [ 6]
 *   [ 7] [ 8] [ 9] [10] [11] [12]
 *   [13] [14] [15] [16] [17] [18]
 *   [19] [20] [21] [22] [23] [24]
 *   [25] [26] [27] [28] [29] [30]
 *   [31] [  ] [  ] [  ] [  ] [  ]
 * 
 * 7 pieces × 5 cells = 35 cells covered, 1 cell = target date (uncovered).
 */

import { writeFileSync, mkdirSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));

const ROWS = 6;
const COLS = 6;
const TOTAL = ROWS * COLS;

// ─── 12 Standard Free Pentominoes ────────────────────────────────────────────
const PENTOMINO_DEFS = {
  F: [[0,1],[0,2],[1,0],[1,1],[2,1]],
  I: [[0,0],[0,1],[0,2],[0,3],[0,4]],
  L: [[0,0],[1,0],[2,0],[3,0],[3,1]],
  N: [[0,1],[1,1],[2,0],[2,1],[3,0]],
  P: [[0,0],[0,1],[1,0],[1,1],[2,0]],
  T: [[0,0],[0,1],[0,2],[1,1],[2,1]],
  U: [[0,0],[0,2],[1,0],[1,1],[1,2]],
  V: [[0,0],[1,0],[2,0],[2,1],[2,2]],
  W: [[0,0],[1,0],[1,1],[2,1],[2,2]],
  X: [[0,1],[1,0],[1,1],[1,2],[2,1]],
  Y: [[0,1],[1,0],[1,1],[2,1],[3,1]],
  Z: [[0,0],[0,1],[1,1],[2,1],[2,2]],
};

// ─── Transformations ─────────────────────────────────────────────────────────
function rotate90(coords) {
  return coords.map(([r, c]) => [c, -r]);
}
function reflectH(coords) {
  return coords.map(([r, c]) => [r, -c]);
}
function normalize(coords) {
  const minR = Math.min(...coords.map(([r]) => r));
  const minC = Math.min(...coords.map(([, c]) => c));
  const s = coords.map(([r, c]) => [r - minR, c - minC]);
  s.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  return s;
}
function getOrientations(base) {
  const seen = new Set();
  const out = [];
  for (let flip = 0; flip < 2; flip++) {
    let c = flip === 0 ? base : reflectH(base);
    for (let rot = 0; rot < 4; rot++) {
      const n = normalize(c);
      const k = JSON.stringify(n);
      if (!seen.has(k)) { seen.add(k); out.push(n); }
      c = rotate90(c);
    }
  }
  return out;
}

// ─── Precompute orientations for all 12 pentominoes ──────────────────────────
const PIECE_ORIENTATIONS = {};
for (const [name, coords] of Object.entries(PENTOMINO_DEFS)) {
  PIECE_ORIENTATIONS[name] = getOrientations(coords);
}

// ─── Precompute all valid placements on the 6×6 grid ─────────────────────────
function computeAllPlacements(name) {
  const orientations = PIECE_ORIENTATIONS[name];
  const all = [];
  const seen = new Set();
  for (const orient of orientations) {
    for (let ar = 0; ar < ROWS; ar++) {
      for (let ac = 0; ac < COLS; ac++) {
        let ok = true;
        const cells = [];
        for (const [dr, dc] of orient) {
          const r = ar + dr, c = ac + dc;
          if (r < 0 || r >= ROWS || c < 0 || c >= COLS) { ok = false; break; }
          cells.push(r * COLS + c);
        }
        if (!ok) continue;
        cells.sort((a, b) => a - b);
        const key = cells.join(',');
        if (!seen.has(key)) { seen.add(key); all.push(cells); }
      }
    }
  }
  return all;
}

function buildCellIndex(placements) {
  const idx = Array.from({ length: TOTAL }, () => []);
  for (let i = 0; i < placements.length; i++) {
    for (const c of placements[i]) idx[c].push(i);
  }
  return idx;
}

const PIECE_DATA = {};
for (const name of Object.keys(PENTOMINO_DEFS)) {
  const pl = computeAllPlacements(name);
  PIECE_DATA[name] = { placements: pl, cellIndex: buildCellIndex(pl) };
}

// ─── Solver ──────────────────────────────────────────────────────────────────
let callCount = 0;

function solve(targetDate, pieceNames) {
  callCount++;
  const board = new Int8Array(TOTAL);
  board[targetDate - 1] = -1;

  const pieces = pieceNames.map((name, i) => ({
    name, id: i + 1,
    placements: PIECE_DATA[name].placements,
    cellIndex: PIECE_DATA[name].cellIndex,
  }));

  // Sort pieces by fewest placements first (most constrained)
  const order = pieces.map((_, i) => i);
  order.sort((a, b) => pieces[a].placements.length - pieces[b].placements.length);

  const used = new Uint8Array(pieces.length);
  const solution = [];

  if (backtrack(board, pieces, used, solution, order)) {
    return solution.map(s => ({ pieceName: s.name, cells: s.cells }));
  }
  return null;
}

function backtrack(board, pieces, used, solution, order) {
  let pos = -1;
  for (let i = 0; i < TOTAL; i++) {
    if (board[i] === 0) { pos = i; break; }
  }
  if (pos === -1) return true;

  for (const pi of order) {
    if (used[pi]) continue;
    const piece = pieces[pi];
    const placementIndices = piece.cellIndex[pos];

    for (const plIdx of placementIndices) {
      const cells = piece.placements[plIdx];
      let ok = true;
      for (const c of cells) { if (board[c] !== 0) { ok = false; break; } }
      if (!ok) continue;

      for (const c of cells) board[c] = piece.id;
      used[pi] = 1;

      if (checkRegions(board)) {
        solution.push({ name: piece.name, cells: cells.map(c => [(c / COLS) | 0, c % COLS]) });
        if (backtrack(board, pieces, used, solution, order)) return true;
        solution.pop();
      }

      for (const c of cells) board[c] = 0;
      used[pi] = 0;
    }
  }
  return false;
}

function checkRegions(board) {
  const vis = new Uint8Array(TOTAL);
  for (let i = 0; i < TOTAL; i++) {
    if (board[i] === 0 && !vis[i]) {
      let sz = 0;
      const st = [i]; vis[i] = 1;
      while (st.length > 0) {
        const p = st.pop(); sz++;
        const r = (p / COLS) | 0, c = p % COLS;
        if (r > 0          && board[p-COLS] === 0 && !vis[p-COLS]) { vis[p-COLS] = 1; st.push(p-COLS); }
        if (r < ROWS-1     && board[p+COLS] === 0 && !vis[p+COLS]) { vis[p+COLS] = 1; st.push(p+COLS); }
        if (c > 0           && board[p-1]    === 0 && !vis[p-1])    { vis[p-1] = 1;    st.push(p-1); }
        if (c < COLS-1      && board[p+1]    === 0 && !vis[p+1])    { vis[p+1] = 1;    st.push(p+1); }
      }
      if (sz % 5 !== 0) return false;
    }
  }
  return true;
}

// ─── Combination Generator ───────────────────────────────────────────────────
function* combinations(arr, k, start = 0) {
  if (k === 0) { yield []; return; }
  for (let i = start; i <= arr.length - k; i++) {
    for (const rest of combinations(arr, k - 1, i + 1)) {
      yield [arr[i], ...rest];
    }
  }
}

// ─── Main ────────────────────────────────────────────────────────────────────
async function main() {
  console.log('🗓️  Calendar Puzzle Solver');
  console.log('   Grid: 6×6 | Dates: 1–31 | Empty: bottom-right 5 cells\n');

  const allNames = Object.keys(PENTOMINO_DEFS);

  // Priority sets — diverse shapes likely to cover all 31 dates
  const prioritySets = [
    ['F','I','L','N','P','T','U','Y'],
    ['F','I','L','N','P','T','V','Y'],
    ['F','I','L','P','T','U','V','W'],
    ['I','L','N','P','T','U','V','Y'],
    ['F','I','L','N','T','U','V','Y'],
    ['F','I','L','N','P','U','V','Y'],
    ['F','I','L','N','P','T','W','Y'],
    ['F','I','L','N','P','T','V','W'],
    ['F','I','L','P','T','U','V','Y'],
    ['F','I','L','N','P','T','U','W'],
    ['F','I','L','N','P','T','U','V'],
    ['F','I','L','N','P','U','W','Y'],
    ['F','I','L','N','T','U','W','Y'],
    ['F','I','N','P','T','U','V','Y'],
    ['F','I','L','N','P','U','V','W'],
    ['F','I','L','P','T','U','W','Y'],
    ['I','L','N','P','T','U','W','Y'],
    ['F','I','L','N','P','T','U','Z'],
    ['F','I','L','N','P','T','V','Z'],
    ['F','I','L','N','P','U','Y','Z'],
  ];

  const tried = new Set();
  const allSets = [];

  for (const s of prioritySets) {
    const key = [...s].sort().join(',');
    if (!tried.has(key)) { tried.add(key); allSets.push(s); }
  }
  for (const combo of combinations(allNames, 8)) {
    const key = combo.join(',');
    if (!tried.has(key)) { tried.add(key); allSets.push(combo); }
  }

  console.log(`Testing ${allSets.length} combinations...\n`);
  let bestCov = 0, bestSet = null;

  for (let ci = 0; ci < allSets.length; ci++) {
    const combo = allSets[ci];
    const t0 = Date.now();
    process.stdout.write(`\r[${ci+1}/${allSets.length}] ${combo.join(',')}                    `);

    const solutions = {};
    let ok = true;

    for (let date = 1; date <= 31; date++) {
      let found = false;
      for (let ex = 0; ex < 8; ex++) {
        const subset = combo.filter((_, i) => i !== ex);
        const sol = solve(date, subset);
        if (sol) {
          solutions[date] = { excludedPiece: combo[ex], placements: sol };
          found = true;
          break;
        }
      }
      if (!found) { ok = false; break; }
      if (Date.now() - t0 > 120_000) { ok = false; break; }  // 2min timeout per set
    }

    if (ok && Object.keys(solutions).length === 31) {
      const elapsed = ((Date.now() - t0) / 1000).toFixed(1);
      console.log(`\n\n✅ Valid set found: ${combo.join(', ')}  (${elapsed}s, ${callCount} solver calls)`);
      writeSolutions(combo, solutions);
      return;
    }

    const cov = Object.keys(solutions).length;
    if (cov > bestCov) {
      bestCov = cov;
      bestSet = combo;
      console.log(`\n   📊 Best: ${cov}/31 — ${combo.join(',')}`);
    }
  }

  console.log(`\n\n❌ No valid set found. Best: ${bestCov}/31 with ${bestSet?.join(', ')}`);
}

function writeSolutions(pieces, solutions) {
  const outDir = join(__dirname, '..', 'src', 'app', 'lib');
  mkdirSync(outDir, { recursive: true });

  const shapes = {};
  for (const name of pieces) shapes[name] = PENTOMINO_DEFS[name];

  const allOrientations = {};
  for (const name of pieces) allOrientations[name] = PIECE_ORIENTATIONS[name];

  const ts = `// Auto-generated by scripts/generate-solutions.mjs — do not edit manually.

export interface PiecePlacement {
  pieceName: string;
  cells: [number, number][];
}

export interface DateSolution {
  excludedPiece: string;
  placements: PiecePlacement[];
}

export const PUZZLE_PIECES = ${JSON.stringify(pieces)} as const;

export const PIECE_SHAPES: Record<string, [number, number][]> = ${JSON.stringify(shapes, null, 2)};

export const PIECE_ORIENTATIONS: Record<string, [number, number][][]> = ${JSON.stringify(allOrientations)};

export const SOLUTIONS: Record<number, DateSolution> = ${JSON.stringify(solutions, null, 2)};
`;

  const outPath = join(outDir, 'precomputed.ts');
  writeFileSync(outPath, ts);
  console.log(`📄 Written to ${outPath}`);
}

main().catch(console.error);
