#!/usr/bin/env node
/**
 * Verify the generated precomputed-hexagonal.ts:
 *  - 6 pieces per date (not 7)
 *  - 30 cells covered (31 board - 1 target)
 *  - no cell is a removed cell
 *  - target cell is never covered
 *  - no overlaps between pieces
 */
import { readFileSync } from 'fs';

const src = readFileSync(new URL('../src/app/lib/precomputed-hexagonal.ts', import.meta.url), 'utf8');

// Pull out SOLUTIONS object via eval-ish JSON-ish parse: convert to JS object.
// Easier: import it as a module.
const mod = await import('../src/app/lib/precomputed-hexagonal.ts');
const SOLUTIONS = mod.SOLUTIONS;
const REMOVED = mod.REMOVED_CELLS;
const removedSet = new Set(REMOVED.map(([r,c]) => `${r},${c}`));

let allOk = true;
for (let date = 1; date <= 31; date++) {
  const sol = SOLUTIONS[date];
  if (!sol) { console.log(`date ${date}: NO SOLUTION`); allOk = false; continue; }

  if (sol.placements.length !== 6) {
    console.log(`date ${date}: expected 6 pieces, got ${sol.placements.length}`); allOk = false;
  }

  const covered = new Map(); // "r,c" -> piece
  let overlap = false;
  for (const p of sol.placements) {
    if (p.cells.length !== 5) { console.log(`date ${date}: piece ${p.pieceName} has ${p.cells.length} cells`); allOk = false; }
    for (const [r, c] of p.cells) {
      const key = `${r},${c}`;
      if (removedSet.has(key)) { console.log(`date ${date}: piece ${p.pieceName} covers REMOVED cell ${key}`); allOk = false; }
      if (covered.has(key)) { console.log(`date ${date}: overlap at ${key} (${covered.get(key)} & ${p.pieceName})`); overlap = true; allOk = false; }
      covered.set(key, p.pieceName);
    }
  }

  if (covered.size !== 30) {
    console.log(`date ${date}: covered ${covered.size} cells (expected 30)`); allOk = false;
  }

  // target cell (date-1 index) must NOT be covered
  const idx = date - 1;
  const tr = Math.floor(idx / 6), tc = idx % 6;
  if (covered.has(`${tr},${tc}`)) { console.log(`date ${date}: target cell ${tr},${tc} is COVERED!`); allOk = false; }
}

console.log(allOk ? '\n✅ All 31 solutions valid: 6 pieces each, 30 cells covered, no removed cells touched, no overlaps, target uncovered.' : '\n❌ Some solutions invalid.');
