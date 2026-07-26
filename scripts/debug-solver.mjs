#!/usr/bin/env node
/**
 * Try different 8-piece sets to find one that solves ALL 31 dates
 */

const ROWS = 6;
const COLS = 6;
const TOTAL = ROWS * COLS;
const BLOCKED_CELLS = [31, 32, 33, 34, 35];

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

function solve(targetDate, pieceNames) {
  const board = new Int8Array(TOTAL);
  board[targetDate - 1] = -1;
  for (const bc of BLOCKED_CELLS) board[bc] = -2;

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
        if (r > 0 && board[p-COLS] === 0 && !vis[p-COLS]) { vis[p-COLS] = 1; st.push(p-COLS); }
        if (r < ROWS-1 && board[p+COLS] === 0 && !vis[p+COLS]) { vis[p+COLS] = 1; st.push(p+COLS); }
        if (c > 0 && board[p-1] === 0 && !vis[p-1]) { vis[p-1] = 1; st.push(p-1); }
        if (c < COLS-1 && board[p+1] === 0 && !vis[p+1]) { vis[p+1] = 1; st.push(p+1); }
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

// Test all C(12,8) = 495 sets
const allNames = Object.keys(PENTOMINO_DEFS);
let bestSet = null, bestCov = 0;

let ci = 0;
for (const combo of combinations(allNames, 8)) {
  ci++;
  
  let solved = 0;
  let failedDates = [];
  
  for (let date = 1; date <= 31; date++) {
    let found = false;
    for (let ex1 = 0; ex1 < 8 && !found; ex1++) {
      for (let ex2 = ex1 + 1; ex2 < 8 && !found; ex2++) {
        const subset = combo.filter((_, i) => i !== ex1 && i !== ex2);
        const sol = solve(date, subset);
        if (sol) found = true;
      }
    }
    if (found) solved++;
    else failedDates.push(date);
  }
  
  if (solved > bestCov) {
    bestCov = solved;
    bestSet = combo;
    console.log(`[${ci}/495] New best: ${solved}/31 with ${combo.join(',')} (failed: ${failedDates.join(',')})`);
  }
  
  if (solved === 31) {
    console.log(`\n✅ FOUND: ${combo.join(',')}`);
    process.exit(0);
  }
  
  if (ci % 50 === 0) {
    process.stdout.write(`\r[${ci}/495] best: ${bestCov}/31`);
  }
}

console.log(`\n\nBest: ${bestCov}/31 with ${bestSet.join(',')}`);
