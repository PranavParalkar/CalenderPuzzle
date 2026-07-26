#!/usr/bin/env node
/**
 * Hexagonal Calendar Puzzle Solver — "No-date blocks removed" variant.
 *
 * Variant rules:
 *   - The 5 no-date cells (row 5, cols 1-5; i.e. indices 31-35) are REMOVED
 *     from the board. Pieces can never touch them.
 *   - Board = 31 date cells (an L-shape: 6x6 minus those 5 corners).
 *   - Pick 7 penthexes. For each date 1-31, exclude 1 piece so the remaining
 *     6 pieces (6 x 5 = 30 cells) tile the 30 cells = (31 board - target date).
 *
 * Output: overwrites src/app/lib/precomputed-hexagonal.ts
 */

import { writeFileSync, mkdirSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));

const ROWS = 6;
const COLS = 6;
const TOTAL = ROWS * COLS;
// 5 no-date cells, removed from the board entirely
const EXCLUDED_CELLS = [31, 32, 33, 34, 35];
const EXCLUDED_SET = new Set(EXCLUDED_CELLS);

// ─── Polyhex Generator (same as original) ────────────────────────────────────
const HEX_DIRS = [[1,0],[0,1],[-1,1],[-1,0],[0,-1],[1,-1]];
function rotate60([q,r]) { return [-r, q+r]; }
function reflect([q,r]) { return [r, q]; }
function canonicalize(coords) {
  let best = null; let current = coords;
  for (let i = 0; i < 12; i++) {
    if (i === 6) current = current.map(reflect);
    current.sort((a,b) => a[0]-b[0] || a[1]-b[1]);
    const dq=current[0][0], dr=current[0][1];
    const shifted = current.map(([q,r]) => [q-dq, r-dr]);
    const str = shifted.map(([q,r]) => `${q},${r}`).join(';');
    if (best === null || str < best) best = str;
    current = current.map(rotate60);
  }
  return best;
}
function generatePolyhexes(size) {
  let shapes = new Set(["0,0"]);
  for (let i = 1; i < size; i++) {
    const nextShapes = new Set();
    for (const shapeStr of shapes) {
      const coords = shapeStr.split(';').map(s => { const [q,r]=s.split(',').map(Number); return [q,r]; });
      const occupied = new Set(shapeStr.split(';'));
      for (const [q,r] of coords) for (const [dq,dr] of HEX_DIRS) {
        const nq=q+dq, nr=r+dr;
        if (!occupied.has(`${nq},${nr}`)) nextShapes.add(canonicalize([...coords,[nq,nr]]));
      }
    }
    shapes = nextShapes;
  }
  return Array.from(shapes).map(s => s.split(';').map(p => { const [q,r]=p.split(',').map(Number); return [q,r]; }));
}
function axialToOffset(q, r) { return { col: q + Math.floor(r/2), row: r }; }
function getOffsetOrientations(baseAxial) {
  const seen = new Set(); const out = [];
  let current = baseAxial;
  for (let i = 0; i < 12; i++) {
    if (i === 6) current = current.map(reflect);
    current.sort((a,b) => a[0]-b[0] || a[1]-b[1]);
    const dq=current[0][0], dr=current[0][1];
    const shifted = current.map(([q,r]) => [q-dq, r-dr]);
    const k = JSON.stringify(shifted);
    if (!seen.has(k)) { seen.add(k); out.push(shifted); }
    current = current.map(rotate60);
  }
  return out;
}

// ─── Placements: reject any that touch an excluded cell ──────────────────────
function computePlacements(axialOrientations) {
  const all = []; const seen = new Set();
  for (const orient of axialOrientations) {
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
      const dq = c - Math.floor(r/2), dr = r;
      let ok = true; const cells = [];
      for (const [q,ro] of orient) {
        const nq=q+dq, nr=ro+dr;
        const { col, row } = axialToOffset(nq, nr);
        if (row<0||row>=ROWS||col<0||col>=COLS) { ok=false; break; }
        const idx = row*COLS+col;
        if (EXCLUDED_SET.has(idx)) { ok=false; break; } // never touch removed cells
        cells.push(idx);
      }
      if (ok) { cells.sort((a,b)=>a-b); const key=cells.join(','); if(!seen.has(key)){seen.add(key);all.push(cells);} }
    }
  }
  return all;
}
function buildCellIndex(placements) {
  const idx = Array.from({length:TOTAL},()=>[]);
  for (let i=0;i<placements.length;i++) for (const c of placements[i]) idx[c].push(i);
  return idx;
}

// ─── Solver ──────────────────────────────────────────────────────────────────
let callCount = 0;
function solve(targetDate, pieces) {
  callCount++;
  const board = new Int8Array(TOTAL);
  board[targetDate-1] = -1;                 // target uncovered
  for (const bc of EXCLUDED_CELLS) board[bc] = -2;  // removed cells

  const order = pieces.map((_,i)=>i);
  order.sort((a,b)=>pieces[a].placements.length-pieces[b].placements.length);
  const used = new Uint8Array(pieces.length); const solution = [];
  if (backtrack(board,pieces,used,solution,order)) return solution.map(s=>({pieceName:s.name,cells:s.cells}));
  return null;
}
function backtrack(board,pieces,used,solution,order) {
  let pos=-1; for (let i=0;i<TOTAL;i++) if(board[i]===0){pos=i;break;}
  if (pos===-1) return true;
  for (const pi of order) {
    if (used[pi]) continue;
    const piece = pieces[pi];
    for (const plIdx of piece.cellIndex[pos]) {
      const cells = piece.placements[plIdx];
      let ok=true; for (const c of cells) if(board[c]!==0){ok=false;break;}
      if (!ok) continue;
      for (const c of cells) board[c]=piece.id;
      used[pi]=1;
      if (checkRegions(board)) {
        solution.push({name:piece.name,cells:cells.map(c=>[(c/COLS)|0,c%COLS])});
        if (backtrack(board,pieces,used,solution,order)) return true;
        solution.pop();
      }
      for (const c of cells) board[c]=0; used[pi]=0;
    }
  }
  return false;
}
function checkRegions(board) {
  const vis = new Uint8Array(TOTAL);
  for (let i=0;i<TOTAL;i++) {
    if (board[i]===0 && !vis[i]) {
      let sz=0; const st=[i]; vis[i]=1;
      while (st.length>0) {
        const p=st.pop(); sz++; const r=(p/COLS)|0, c=p%COLS;
        const neighbors=[];
        if (r%2===0) neighbors.push([r,c+1],[r-1,c],[r-1,c-1],[r,c-1],[r+1,c-1],[r+1,c]);
        else neighbors.push([r,c+1],[r-1,c+1],[r-1,c],[r,c-1],[r+1,c],[r+1,c+1]);
        for (const [nr,nc] of neighbors) if (nr>=0&&nr<ROWS&&nc>=0&&nc<COLS) { const np=nr*COLS+nc; if(board[np]===0&&!vis[np]){vis[np]=1;st.push(np);} }
      }
      if (sz%5!==0) return false;
    }
  }
  return true;
}
function* combinations(arr,k,start=0){ if(k===0){yield[];return;} for(let i=start;i<=arr.length-k;i++) for(const rest of combinations(arr,k-1,i+1)) yield [arr[i],...rest]; }

// ─── Main ────────────────────────────────────────────────────────────────────
async function main() {
  console.log('🏁 Hexagonal "no-date blocks removed" Solver');
  console.log('   Board: 31 cells (6x6 minus 5 no-date corners) | 6 of 7 penthexes cover 30 cells\n');

  const penthexes = generatePolyhexes(5);
  const chars = 'ABCDEFGHIJKLMNOPQRSTUV';
  const PENTHEX_DEFS = {};
  for (let i=0;i<penthexes.length;i++) PENTHEX_DEFS[chars[i]] = penthexes[i];
  const ORIENT = {};
  for (const [name,coords] of Object.entries(PENTHEX_DEFS)) ORIENT[name] = getOffsetOrientations(coords);

  const allNames = Object.keys(PENTHEX_DEFS);

  // Prioritize the existing A-G set first (already verified feasible),
  // then fall back to an exhaustive 7-piece search if needed.
  const prioritySets = [
    ['A','B','C','D','E','F','G'],
  ];
  const tried = new Set();
  const allSets = [];
  for (const s of prioritySets) {
    const key=[...s].sort().join(',');
    if (!tried.has(key)) { tried.add(key); allSets.push(s); }
  }
  for (const combo of combinations(allNames, 7)) {
    const key=combo.join(',');
    if (!tried.has(key)) { tried.add(key); allSets.push(combo); }
  }

  console.log(`Testing ${allSets.length} candidate 7-piece sets...\n`);

  for (let ci=0; ci<allSets.length; ci++) {
    const combo = allSets[ci];
    const piecesData = combo.map((name,i) => {
      const pl = computePlacements(ORIENT[name]);
      return { name, id:i+1, placements:pl, cellIndex:buildCellIndex(pl) };
    });
    // Skip sets with over-constrained pieces
    let minPl=Infinity; for (const p of piecesData) if (p.placements.length<minPl) minPl=p.placements.length;
    if (minPl<10) continue;

    process.stdout.write(`\r[${ci+1}/${allSets.length}] ${combo.join(',')}                    `);

    const dateSolutions = {};
    let ok = true;
    for (let date=1; date<=31; date++) {
      let found = false;
      // Exclude 1 of 7 pieces -> 6 pieces cover 30 cells
      for (let ex=0; ex<7; ex++) {
        const subset = piecesData.filter((_,i)=>i!==ex);
        const sol = solve(date, subset);
        if (sol) { dateSolutions[date]={excludedPiece:combo[ex], placements:sol}; found=true; break; }
      }
      if (!found) { ok=false; break; }
    }

    if (ok && Object.keys(dateSolutions).length===31) {
      console.log(`\n\n🎉 SUCCESS! 7-piece set: ${combo.join(', ')}  (${callCount} solver calls)`);
      writeSolutions(combo, PENTHEX_DEFS, ORIENT, dateSolutions);
      return;
    }
  }
  console.log('\n❌ No valid 7-piece set found.');
}

function writeSolutions(pieces, PENTHEX_DEFS, PIECE_ORIENTATIONS, solutions) {
  const outDir = join(__dirname, '..', 'src', 'app', 'lib');
  mkdirSync(outDir, { recursive: true });

  const shapes = {};
  for (const name of pieces) shapes[name] = PENTHEX_DEFS[name];
  const allOrientations = {};
  for (const name of pieces) allOrientations[name] = PIECE_ORIENTATIONS[name];

  const ts = `// Auto-generated by scripts/generate-hexagonal-nodate.mjs — do not edit manually.
// Variant: 5 no-date cells (row 5, cols 1-5) are removed from the board.
// 6 of 7 penthexes cover the 30 cells around the target date.

export interface PiecePlacement {
  pieceName: string;
  cells: [number, number][]; // [row, col] in odd-r offset coordinates
}

export interface DateSolution {
  excludedPiece: string;
  placements: PiecePlacement[];
}

export const PUZZLE_PIECES = ${JSON.stringify(pieces)} as const;

// Cells with no date, removed from the board (pieces never touch these).
export const REMOVED_CELLS: [number, number][] = ${JSON.stringify(EXCLUDED_CELLS.map(c => [(c/COLS)|0, c%COLS]))};

export const PIECE_SHAPES: Record<string, [number, number][]> = ${JSON.stringify(shapes, null, 2)}; // axial
export const PIECE_ORIENTATIONS: Record<string, [number, number][][]> = ${JSON.stringify(allOrientations)}; // axial
export const SOLUTIONS: Record<number, DateSolution> = ${JSON.stringify(solutions, null, 2)};
`;

  const outPath = join(outDir, 'precomputed-hexagonal.ts');
  writeFileSync(outPath, ts);
  console.log(`📄 Written to ${outPath}`);
}

main().catch(console.error);
