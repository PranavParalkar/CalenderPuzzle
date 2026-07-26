#!/usr/bin/env node
/**
 * Diagnose why date 25 is impossible on the classic 31-cell L-board.
 *
 * When date 25 is the target, the cell 25 (row 4, col 0) is uncovered.
 * Cell 31 (row 5, col 0) is the ONLY non-removed cell in row 5.
 * In square-grid adjacency, cell 31's only remaining neighbor is cell 25.
 * But cell 25 is the target (uncovered). So cell 31 is an ISOLATED empty cell.
 * A pentomino covers 5 connected cells — it can NEVER cover just 1 isolated cell.
 * Therefore the region check (every empty region % 5 === 0) always fails.
 */

const ROWS = 6, COLS = 6;
// Map board: 1 = date cell present, 0 = removed (no-date), T = target
const EXCLUDED = new Set([31,32,33,34,35]); // indices
const TARGET = 24; // index of date 25 (25-1)

console.log('Board layout (date 25 = target, cells 31-35 removed):');
for (let r = 0; r < ROWS; r++) {
  let line = '';
  for (let c = 0; c < COLS; c++) {
    const idx = r*COLS + c;
    if (idx === TARGET) line += '[25T] ';
    else if (EXCLUDED.has(idx)) line += ' ..   ';
    else line += `[${String(idx+1).padStart(2)}]  `;
  }
  console.log(line);
}

// Neighbors of cell 31 (index 30) in square grid (up/down/left/right)
const cell31 = 30;
const r = Math.floor(cell31/COLS), c = cell31%COLS;
const neighbors = [];
if (r>0)     neighbors.push({idx: cell31-COLS, label:`up=cell${cell31-COLS+1}`});
if (r<ROWS-1)neighbors.push({idx: cell31+COLS, label:`down=cell${cell31+COLS+1}`});
if (c>0)     neighbors.push({idx: cell31-1,    label:`left=cell${cell31}`});
if (c<COLS-1)neighbors.push({idx: cell31+1,    label:`right=cell${cell31+2}`});
console.log(`\nCell 31 (index 30) at [r=${r},c=${c}] grid neighbors:`);
for (const n of neighbors) {
  const status = EXCLUDED.has(n.idx) ? 'REMOVED' : (n.idx===TARGET ? 'TARGET(uncovered)' : 'present');
  console.log(`  ${n.label} -> ${status}`);
}

console.log(`\nVerdict:`);
const presentNeighbors = neighbors.filter(n => !EXCLUDED.has(n.idx) && n.idx !== TARGET);
console.log(`  When date 25 is target, cell 31 has ${presentNeighbors.length} coverable neighbor(s).`);
console.log(`  Cell 31 is a single isolated empty cell. No pentomino (5 connected cells)`);
console.log(`  can cover it. Region-size invariant (% 5 == 0) is violated -> IMPOSSIBLE.`);
