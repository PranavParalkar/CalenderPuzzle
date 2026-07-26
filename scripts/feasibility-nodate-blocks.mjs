#!/usr/bin/env node
/**
 * Feasibility check for the "no-date blocks removed" variant.
 *
 * New rules:
 *   - The 5 bottom-right cells (row 5, cols 1-5) have NO date and are REMOVED
 *     from the board entirely. Pieces can never touch them.
 *   - Board = 31 date cells (the L-shape 6x6 minus those 5 corners).
 *   - Pick 7 pentominoes. For each date 1-31, exclude 1 piece so the remaining
 *     6 pieces (6 x 5 = 30) tile the 30 cells = (31 board cells - target date).
 *
 * This script checks whether such a 7-piece set exists for the classic puzzle.
 */

const ROWS = 6;
const COLS = 6;
const TOTAL = ROWS * COLS;
// Cells with NO date, removed from the board: row 5 (0-indexed), cols 1..5
const EXCLUDED_CELLS = [31, 32, 33, 34, 35]; // indices 31..35
const EXCLUDED_SET = new Set(EXCLUDED_CELLS);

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

function rotate90(coords) { return coords.map(([r, c]) => [c, -r]); }
function reflectH(coords) { return coords.map(([r, c]) => [r, -c]); }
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

const PIECE_ORIENTATIONS = {};
for (const [name, coords] of Object.entries(PENTOMINO_DEFS)) {
  PIECE_ORIENTATIONS[name] = getOrientations(coords);
}

// Compute placements, REJECTING any that touch an excluded (no-date) cell.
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
          const idx = r * COLS + c;
          if (EXCLUDED_SET.has(idx)) { ok = false; break; } // can't touch no-date cells
          cells.push(idx);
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

function solve(targetDate, pieceNames) {
  const board = new Int8Array(TOTAL);
  board[targetDate - 1] = -1;          // target date uncovered
  for (const bc of EXCLUDED_CELLS) board[bc] = -2; // removed cells

  const pieces = pieceNames.map((name, i) => ({
    name, id: i + 1,
    placements: PIECE_DATA[name].placements,
    cellIndex: PIECE_DATA[name].cellIndex,
  }));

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
        if (r > 0      && board[p-COLS] === 0 && !vis[p-COLS]) { vis[p-COLS] = 1; st.push(p-COLS); }
        if (r < ROWS-1 && board[p+COLS] === 0 && !vis[p+COLS]) { vis[p+COLS] = 1; st.push(p+COLS); }
        if (c > 0      && board[p-1]    === 0 && !vis[p-1])    { vis[p-1]    = 1; st.push(p-1); }
        if (c < COLS-1 && board[p+1]    === 0 && !vis[p+1])    { vis[p+1]    = 1; st.push(p+1); }
      }
      if (sz % 5 !== 0) return false;
    }
  }
  return true;
}

function* combinations(arr, k, start = 0) {
  if (k === 0) { yield []; return; }
  for (let i = start; i <= arr.length - k; i++) {
    for (const rest of combinations(arr, k - 1, i + 1)) {
      yield [arr[i], ...rest];
    }
  }
}

// ─── Main ────────────────────────────────────────────────────────────────────
// MODE: "strict" = 7 available, choose 6 (original request)
//       "8avail" = 8 available, choose 6 (the natural modification)
const MODE = process.argv[2] || 'strict';
const AVAIL = MODE === '8avail' ? 8 : 7;
const choose = AVAIL; // we iterate combinations of `AVAIL` pieces as the available pool

const allNames = Object.keys(PENTOMINO_DEFS);
const totalCombos = AVAIL === 8 ? 495 : 792;
console.log(`MODE=${MODE}: ${AVAIL} pieces available, choose 6 to cover. C(12,${AVAIL}) = ${totalCombos} sets.\n`);

let bestCov = 0, bestSet = null;
let ci = 0;
const failureTally = {}; // date -> count of sets that failed on it

for (const combo of combinations(allNames, AVAIL)) {
  ci++;
  let solved = 0;
  const failedDates = [];

  for (let date = 1; date <= 31; date++) {
    let found = false;
    // Try every 6-subset (exclude `AVAIL - 6` pieces)
    for (const subset of combinations(combo, 6)) {
      const sol = solve(date, subset);
      if (sol) { found = true; break; }
    }
    if (found) solved++;
    else {
      failedDates.push(date);
      failureTally[date] = (failureTally[date] || 0) + 1;
    }
  }

  if (solved > bestCov) {
    bestCov = solved;
    bestSet = combo;
    console.log(`[${ci}/${totalCombos}] New best: ${solved}/31 with ${combo.join(',')}  (failed: ${failedDates.join(',')})`);
  }

  if (solved === 31) {
    console.log(`\n✅ FEASIBLE! ${AVAIL}-piece set solves ALL 31 dates: ${combo.join(', ')}`);
    process.exit(0);
  }

  if (ci % (AVAIL === 8 ? 25 : 50) === 0) {
    process.stdout.write(`\r[${ci}/${totalCombos}] best so far: ${bestCov}/31                    `);
  }
}

console.log(`\n\n❌ NOT feasible with any ${AVAIL}-piece set. Best: ${bestCov}/31 with ${bestSet?.join(', ')}`);
console.log(`\nFailure tally (date -> how many of ${ci} sets failed on it):`);
const sorted = Object.entries(failureTally).sort((a,b) => Number(a[0]) - Number(b[0]));
for (const [d, n] of sorted) console.log(`  date ${d}: ${n}/${ci} sets failed`);
