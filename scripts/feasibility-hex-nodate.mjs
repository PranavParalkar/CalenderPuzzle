#!/usr/bin/env node
/**
 * Hexagonal feasibility check for the "no-date blocks removed" variant.
 * Reuses the penthex generator from generate-hexagonal-solutions.mjs.
 *
 * Rules: remove the 5 no-date cells (row 5, cols 1-5) from the 6x6 hex board.
 * For each date 1-31, tile the remaining 30 cells (31 - target) with 6 penthexes.
 * MODE '8avail' tests the already-found 8-penthex set from precomputed-hexagonal.ts
 * to see if date 25 (and all dates) are reachable with 6-of-8.
 */

import { writeFileSync, mkdirSync } from 'fs';
import { readFileSync } from 'fs';

const ROWS = 6;
const COLS = 6;
const TOTAL = ROWS * COLS;
const EXCLUDED_CELLS = [31, 32, 33, 34, 35]; // row 5, cols 1-5
const EXCLUDED_SET = new Set(EXCLUDED_CELLS);

// ─── Hex geometry (copied from generator) ────────────────────────────────────
const HEX_DIRS = [[1,0],[0,1],[-1,1],[-1,0],[0,-1],[1,-1]];
function rotate60([q,r]) { return [-r, q+r]; }
function reflect([q,r]) { return [r, q]; }
function canonicalize(coords) {
  let best = null; let current = coords;
  for (let i = 0; i < 12; i++) {
    if (i === 6) current = current.map(reflect);
    current.sort((a,b) => a[0]-b[0] || a[1]-b[1]);
    const dq = current[0][0], dr = current[0][1];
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
        if (EXCLUDED_SET.has(idx)) { ok=false; break; } // can't touch removed cells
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
function solve(targetDate, pieces) {
  const board = new Int8Array(TOTAL);
  board[targetDate-1] = -1;
  for (const bc of EXCLUDED_CELLS) board[bc] = -2;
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

// ─── Load the existing 8-penthex set ─────────────────────────────────────────
const pre = readFileSync(new URL('../src/app/lib/precomputed-hexagonal.ts', import.meta.url), 'utf8');
const m = pre.match(/PUZZLE_PIECES\s*=\s*(\[[^\]]*\])/);
const chosen = JSON.parse(m[1]);
console.log(`Existing hex set: ${chosen.join(', ')}`);

const penthexes = generatePolyhexes(5);
const chars = 'ABCDEFGHIJKLMNOPQRSTUV';
const PENTHEX_DEFS = {};
for (let i=0;i<penthexes.length;i++) PENTHEX_DEFS[chars[i]] = penthexes[i];
const ORIENT = {};
for (const [name,coords] of Object.entries(PENTHEX_DEFS)) ORIENT[name] = getOffsetOrientations(coords);

const piecesData = chosen.map((name,i) => {
  const pl = computePlacements(ORIENT[name]);
  return { name, id:i+1, placements:pl, cellIndex:buildCellIndex(pl) };
});

console.log(`\nTesting all 31 dates with 6-of-8 penthexes (no-date cells removed)...`);
let solved = 0; const failed = [];
for (let date=1; date<=31; date++) {
  let found = false;
  for (const subset of combinations(chosen, 6)) {
    const sub = piecesData.filter(p => subset.includes(p.name));
    if (solve(date, sub)) { found=true; break; }
  }
  if (found) solved++; else failed.push(date);
  process.stdout.write(`\rdate ${date}: ${found?'OK':'FAIL'}  (solved ${solved}/${date})`);
}
console.log(`\n\nResult: ${solved}/31 solved. Failed dates: ${failed.join(',')}`);
