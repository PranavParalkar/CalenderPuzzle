#!/usr/bin/env node
/**
 * Hexagonal Calendar Puzzle Solver
 * 
 * Generates the 22 free penthexes, selects 8 of them, and finds a set
 * that can solve all 31 dates on a 6x6 hex grid.
 */

import { writeFileSync, mkdirSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));

const ROWS = 6;
const COLS = 6;
const TOTAL = ROWS * COLS;

// ─── Polyhex Generator ───────────────────────────────────────────────────────
const HEX_DIRS = [
  [1, 0], [0, 1], [-1, 1],
  [-1, 0], [0, -1], [1, -1]
];

function rotate60([q, r]) {
  return [-r, q + r];
}

function reflect([q, r]) {
  return [r, q];
}

function canonicalize(coords) {
  let best = null;
  
  let current = coords;
  for (let i = 0; i < 12; i++) {
    if (i === 6) current = current.map(reflect);
    
    // Sort to find the unique "first" coordinate
    current.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const dq = current[0][0];
    const dr = current[0][1];
    
    const shifted = current.map(([q, r]) => [q - dq, r - dr]);
    
    const str = shifted.map(([q, r]) => `${q},${r}`).join(';');
    if (best === null || str < best) {
      best = str;
    }
    
    current = current.map(rotate60);
  }
  return best;
}

function generatePolyhexes(size) {
  let shapes = new Set(["0,0"]);
  
  for (let i = 1; i < size; i++) {
    const nextShapes = new Set();
    for (const shapeStr of shapes) {
      const coords = shapeStr.split(';').map(s => {
        const [q, r] = s.split(',').map(Number);
        return [q, r];
      });
      
      const occupied = new Set(shapeStr.split(';'));
      
      for (const [q, r] of coords) {
        for (const [dq, dr] of HEX_DIRS) {
          const nq = q + dq, nr = r + dr;
          if (!occupied.has(`${nq},${nr}`)) {
            nextShapes.add(canonicalize([...coords, [nq, nr]]));
          }
        }
      }
    }
    shapes = nextShapes;
  }
  
  return Array.from(shapes).map(s => s.split(';').map(p => {
    const [q, r] = p.split(',').map(Number);
    return [q, r];
  }));
}

// ─── Grid Logic ──────────────────────────────────────────────────────────────
// The grid is a 6x6 odd-r offset array.
// To place a polyhex (which is in axial coords), we must convert it to offset coords.
// odd-r offset to axial: q = col - floor(row/2), r = row
// axial to odd-r offset: col = q + floor(r/2), row = r

function axialToOffset(q, r) {
  const row = r;
  const col = q + Math.floor(r / 2);
  return [col, row];
}

// For finding orientations on the board, we pre-generate all unique offset orientations for each piece.
function getOffsetOrientations(baseAxial) {
  const seen = new Set();
  const out = [];
  
  let current = baseAxial;
  for (let i = 0; i < 12; i++) {
    if (i === 6) current = current.map(reflect);
    
    // Convert to offset coordinates
    const offsetCoords = current.map(([q, r]) => axialToOffset(q, r));
    
    // Normalize offset coordinates (shift to minCol=0, minRow=0)
    // Note: Due to the odd-r shift, translating in offset space is not totally trivial.
    // However, translating a piece on the board is done by shifting its (q,r) origin.
    // It is MUCH safer to keep pieces in axial coords, and translate them in axial space,
    // THEN convert to offset to check bounds!
    
    // So we don't normalize here. We just store the unique axial orientations (normalized in axial).
    current.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const dq = current[0][0];
    const dr = current[0][1];
    const shifted = current.map(([q, r]) => [q - dq, r - dr]);
    
    const k = JSON.stringify(shifted);
    if (!seen.has(k)) { seen.add(k); out.push(shifted); }
    
    current = current.map(rotate60);
  }
  return out;
}

// ─── Solver ──────────────────────────────────────────────────────────────────
function computePlacements(axialOrientations) {
  const all = [];
  const seen = new Set();
  for (const orient of axialOrientations) {
    // Try placing the piece with its origin (which is (0,0) in axial) at every board cell.
    // For a hex grid, an axial translation is just (q + dq, r + dr)
    // Board covers cols 0..5 and rows 0..5 in offset.
    // Let's iterate over all board cells, find their axial coords, and use that as (dq, dr).
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const dq = c - Math.floor(r / 2);
        const dr = r;
        
        let ok = true;
        const cells = [];
        for (const [q, ro] of orient) {
          const nq = q + dq;
          const nr = ro + dr;
          const [col, row] = axialToOffset(nq, nr);
          
          if (row < 0 || row >= ROWS || col < 0 || col >= COLS) { ok = false; break; }
          cells.push(row * COLS + col);
        }
        
        if (ok) {
          cells.sort((a, b) => a - b);
          const key = cells.join(',');
          if (!seen.has(key)) { seen.add(key); all.push(cells); }
        }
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

      // Hexagonal region checking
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
        
        // Hex neighbors in odd-r
        const neighbors = [];
        if (r % 2 === 0) {
          neighbors.push([r, c+1], [r-1, c], [r-1, c-1], [r, c-1], [r+1, c-1], [r+1, c]);
        } else {
          neighbors.push([r, c+1], [r-1, c+1], [r-1, c], [r, c-1], [r+1, c], [r+1, c+1]);
        }
        
        for (const [nr, nc] of neighbors) {
          if (nr >= 0 && nr < ROWS && nc >= 0 && nc < COLS) {
            const np = nr * COLS + nc;
            if (board[np] === 0 && !vis[np]) {
              vis[np] = 1; st.push(np);
            }
          }
        }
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
async function main() {
  console.log('🏁 Starting Hexagonal Puzzle Solver...');
  
  const penthexes = generatePolyhexes(5);
  console.log(`Generated ${penthexes.length} free penthexes (should be 22).`);

  // Assign letters A-V to the penthexes
  const PENTHEX_DEFS = {};
  const chars = 'ABCDEFGHIJKLMNOPQRSTUV';
  for (let i = 0; i < penthexes.length; i++) {
    PENTHEX_DEFS[chars[i]] = penthexes[i];
  }

  const PIECE_ORIENTATIONS = {};
  for (const [name, coords] of Object.entries(PENTHEX_DEFS)) {
    PIECE_ORIENTATIONS[name] = getOffsetOrientations(coords);
  }

  const allNames = Object.keys(PENTHEX_DEFS);

  // We only need ONE valid set of 8 pieces. 
  // There are C(22, 8) = 319,770 combinations. We will test random combos or sequentially.
  console.log('Searching for a valid subset of 8 penthexes...');

  // Shuffle allNames to randomize the search, so we don't get stuck in a bad branch
  // But we'll try sequential first, it usually finds one very quickly.
  const tried = new Set();
  
  // Let's create a curated "priority" set of penthexes that look nice (less clunky)
  // For now, we just iterate.
  const comboIter = combinations(allNames, 8);
  
  let ci = 0;
  let bestCov = 0;
  
  for (const combo of comboIter) {
    ci++;
    if (ci % 100 === 0) {
      process.stdout.write(`\rTested ${ci} combinations... best coverage: ${bestCov}/31`);
    }

    const piecesData = combo.map((name, i) => {
      const pl = computePlacements(PIECE_ORIENTATIONS[name]);
      return { name, id: i + 1, placements: pl, cellIndex: buildCellIndex(pl) };
    });
    
    // Quick heuristic: sum of placements should be healthy
    let minPl = Infinity;
    for (const p of piecesData) if (p.placements.length < minPl) minPl = p.placements.length;
    if (minPl < 10) continue; // Skip sets with very constrained pieces

    const dateSolutions = {};
    let ok = true;
    for (let date = 1; date <= 31; date++) {
      let found = false;
      for (let ex = 0; ex < 8; ex++) {
        const subset = piecesData.filter((_, i) => i !== ex);
        const sol = solve(date, subset);
        if (sol) {
          dateSolutions[date] = { excludedPiece: combo[ex], placements: sol };
          found = true;
          break;
        }
      }
      if (!found) { ok = false; break; }
    }

    const cov = Object.keys(dateSolutions).length;
    if (cov > bestCov) bestCov = cov;
    
    if (ok && cov === 31) {
      console.log(`\n\n🎉 SUCCESS! Valid set of 8 penthexes found!`);
      console.log(`Pieces: ${combo.join(',')}`);
      
      writeSolutions(combo, PENTHEX_DEFS, PIECE_ORIENTATIONS, dateSolutions);
      return;
    }
  }
  
  console.log('\n❌ Could not find a valid set.');
}

function writeSolutions(pieces, PENTHEX_DEFS, PIECE_ORIENTATIONS, solutions) {
  const outDir = join(__dirname, '..', 'src', 'app', 'lib');
  mkdirSync(outDir, { recursive: true });

  const shapes = {};
  for (const name of pieces) shapes[name] = PENTHEX_DEFS[name];

  const allOrientations = {};
  for (const name of pieces) allOrientations[name] = PIECE_ORIENTATIONS[name];

  const ts = `// Auto-generated by scripts/generate-hexagonal-solutions.mjs — do not edit manually.

export interface PiecePlacement {
  pieceName: string;
  cells: [number, number][]; // [row, col] in odd-r offset coordinates
}

export interface DateSolution {
  excludedPiece: string;
  placements: PiecePlacement[];
}

export const PUZZLE_PIECES = ${JSON.stringify(pieces)} as const;
export const PIECE_SHAPES: Record<string, [number, number][]> = ${JSON.stringify(shapes, null, 2)}; // axial
export const PIECE_ORIENTATIONS: Record<string, [number, number][][]> = ${JSON.stringify(allOrientations)}; // axial
export const SOLUTIONS: Record<number, DateSolution> = ${JSON.stringify(solutions, null, 2)};
`;

  const outPath = join(outDir, 'precomputed-hexagonal.ts');
  writeFileSync(outPath, ts);
  console.log(`📄 Written to ${outPath}`);
}

main().catch(console.error);
