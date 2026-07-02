#!/usr/bin/env node
/**
 * Checkerboard Calendar Puzzle Solver
 * 
 * Finds 8 pentominoes and their required checkerboard parity assignments 
 * (B-heavy or W-heavy) to solve all 31 dates on a 6x6 grid.
 */

import { writeFileSync, mkdirSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));

const ROWS = 6;
const COLS = 6;
const TOTAL = ROWS * COLS;

// 12 Standard Free Pentominoes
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

// B_heavy means covering 3 Black cells on the board.
// Board cell (r, c) is Black if (r+c)%2 === 0.
function computePlacements(name, isBHeavy) {
  const orientations = PIECE_ORIENTATIONS[name];
  const all = [];
  const seen = new Set();
  for (const orient of orientations) {
    for (let ar = 0; ar < ROWS; ar++) {
      for (let ac = 0; ac < COLS; ac++) {
        let ok = true;
        const cells = [];
        let blackCount = 0;
        for (const [dr, dc] of orient) {
          const r = ar + dr, c = ac + dc;
          if (r < 0 || r >= ROWS || c < 0 || c >= COLS) { ok = false; break; }
          cells.push(r * COLS + c);
          if ((r + c) % 2 === 0) blackCount++;
        }
        if (!ok) continue;
        // Enforce checkerboard parity requirement
        if (isBHeavy && blackCount !== 3) continue;
        if (!isBHeavy && blackCount !== 2) continue;
        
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

let callCount = 0;
function solve(targetDate, pieces) {
  callCount++;
  const board = new Int8Array(TOTAL);
  board[targetDate - 1] = -1;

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

function* combinations(arr, k, start = 0) {
  if (k === 0) { yield []; return; }
  for (let i = start; i <= arr.length - k; i++) {
    for (const rest of combinations(arr, k - 1, i + 1)) {
      yield [arr[i], ...rest];
    }
  }
}

async function main() {
  console.log('🏁 Starting Checkerboard Puzzle Solver...');

  const allNames = Object.keys(PENTOMINO_DEFS);
  
  // We'll prioritize our original set of 8 first.
  const prioritySets = [
    ['F','I','L','N','P','T','U','Y']
  ];
  
  const tried = new Set();
  const allSets = [];

  for (const s of prioritySets) {
    const key = [...s].sort().join(',');
    if (!tried.has(key)) { tried.add(key); allSets.push(s); }
  }
  for (const combo of combinations(allNames, 8)) {
    const key = [...combo].sort().join(',');
    if (!tried.has(key)) { tried.add(key); allSets.push(combo); }
  }

  for (let ci = 0; ci < allSets.length; ci++) {
    const currentSet = allSets[ci];
    console.log(`\nTesting set ${ci+1}: ${currentSet.join(',')}`);
    
    // Test all C(8, 4) = 70 B-heavy assignments
    const bHeavyCombos = Array.from(combinations(currentSet, 4));
    
    for (const bHeavyNames of bHeavyCombos) {
      const isBHeavy = {};
      currentSet.forEach(p => isBHeavy[p] = false);
      bHeavyNames.forEach(p => isBHeavy[p] = true);
      
      const piecesData = currentSet.map((name, i) => {
        const pl = computePlacements(name, isBHeavy[name]);
        return { name, id: i + 1, isBHeavy: isBHeavy[name], placements: pl, cellIndex: buildCellIndex(pl) };
      });
      
      const dateSolutions = {};
      let ok = true;
      for (let date = 1; date <= 31; date++) {
        // Determine board parity for this date.
        // The 6x6 grid naturally has 18 Black and 18 White.
        // Target date cell parity:
        const r = Math.floor((date - 1) / COLS);
        const c = (date - 1) % COLS;
        const targetIsBlack = ((r + c) % 2 === 0);
        
        let found = false;
        for (let ex = 0; ex < 8; ex++) {
          const subset = piecesData.filter((_, i) => i !== ex);
          const bCount = subset.filter(p => p.isBHeavy).length;
          
          // If target is Black, remaining board requires exactly 3 B-heavy pieces
          // If target is White, remaining board requires exactly 4 B-heavy pieces
          if (targetIsBlack && bCount !== 3) continue;
          if (!targetIsBlack && bCount !== 4) continue;
          
          const sol = solve(date, subset);
          if (sol) {
            dateSolutions[date] = { excludedPiece: currentSet[ex], placements: sol };
            found = true;
            break;
          }
        }
        if (!found) { ok = false; break; }
      }
      
      if (ok && Object.keys(dateSolutions).length === 31) {
        console.log('\n🎉 SUCCESS! Valid checkerboard assignment found!');
        console.log(`Pieces: ${currentSet.join(',')}`);
        console.log(`B-Heavy pieces: ${bHeavyNames.join(',')}`);
        console.log(`W-Heavy pieces: ${currentSet.filter(p => !bHeavyNames.includes(p)).join(',')}`);
        
        writeSolutions(currentSet, isBHeavy, dateSolutions);
        return;
      }
    }
  }
  
  console.log('\n❌ Could not find any valid checkerboard set.');
}

function writeSolutions(pieces, isBHeavy, solutions) {
  const outDir = join(__dirname, '..', 'src', 'app', 'lib');
  mkdirSync(outDir, { recursive: true });

  const shapes = {};
  for (const name of pieces) shapes[name] = PENTOMINO_DEFS[name];

  const allOrientations = {};
  for (const name of pieces) allOrientations[name] = PIECE_ORIENTATIONS[name];

  const ts = `// Auto-generated by scripts/generate-checkerboard-solutions.mjs — do not edit manually.

export interface PiecePlacement {
  pieceName: string;
  cells: [number, number][];
}

export interface DateSolution {
  excludedPiece: string;
  placements: PiecePlacement[];
}

export const PUZZLE_PIECES = ${JSON.stringify(pieces)} as const;
export const B_HEAVY_PIECES = ${JSON.stringify(pieces.filter(p => isBHeavy[p]))} as const;
export const W_HEAVY_PIECES = ${JSON.stringify(pieces.filter(p => !isBHeavy[p]))} as const;

export const PIECE_SHAPES: Record<string, [number, number][]> = ${JSON.stringify(shapes, null, 2)};
export const PIECE_ORIENTATIONS: Record<string, [number, number][][]> = ${JSON.stringify(allOrientations)};
export const SOLUTIONS: Record<number, DateSolution> = ${JSON.stringify(solutions, null, 2)};
`;

  const outPath = join(outDir, 'precomputed-checkerboard.ts');
  writeFileSync(outPath, ts);
  console.log(`📄 Written to ${outPath}`);
}

main().catch(console.error);
