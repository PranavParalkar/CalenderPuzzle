'use client';

import { useState, useEffect, useMemo } from 'react';
import styles from './HexagonalPuzzle.module.css';
import { SOLUTIONS, PUZZLE_PIECES, PIECE_SHAPES, REMOVED_CELLS } from '../lib/precomputed-hexagonal';

const ROWS = 6;
const COLS = 6;

// Cells with no date are removed from the board entirely (variant rule).
const REMOVED_SET = new Set(REMOVED_CELLS.map(([r, c]) => `${r},${c}`));

// Hex Math (Pointy Topped)
const HEX_SIZE = 30; // Radius
const HEX_WIDTH = Math.sqrt(3) * HEX_SIZE;
const HEX_HEIGHT = 2 * HEX_SIZE;
const Y_OFFSET = HEX_HEIGHT * 0.75;
const X_OFFSET = HEX_WIDTH;

function dateAt(r: number, c: number): number {
  const idx = r * COLS + c;
  return idx < 31 ? idx + 1 : 0;
}

const PIECE_COLORS: Record<string, string> = {
  A: '#ff6b9d',
  B: '#a78bfa',
  C: '#67e8f9',
  D: '#4ade80',
  E: '#fbbf24',
  F: '#fb923c',
  G: '#818cf8',
  H: '#34d399',
};

// Axial to odd-r offset
function axialToOffset(q: number, r: number) {
  return { col: q + Math.floor(r / 2), row: r };
}

/* ─── Small piece shape renderer ─── */
function PieceShape({ name, scale = 0.5, className }: { name: string; scale?: number; className?: string }) {
  const shape = PIECE_SHAPES[name];
  if (!shape) return null;

  // Compute offset bounding box for rendering
  let minC = Infinity, maxC = -Infinity, minR = Infinity, maxR = -Infinity;
  const offsets = shape.map(([q, r]) => {
    const { col, row } = axialToOffset(q, r);
    if (col < minC) minC = col;
    if (col > maxC) maxC = col;
    if (row < minR) minR = row;
    if (row > maxR) maxR = row;
    return { col, row };
  });
  
  // Normalize
  const normOffsets = offsets.map(o => ({
    c: o.col - minC,
    r: o.row - minR
  }));

  const renderCols = maxC - minC + 1;
  const renderRows = maxR - minR + 1;

  const w = HEX_WIDTH * scale;
  const h = HEX_HEIGHT * scale;
  const dx = w;
  const dy = h * 0.75;
  
  // Add extra half width if there are odd rows to account for shift
  const totalW = (renderCols + 0.5) * dx;
  const totalH = (renderRows * dy) + (h * 0.25);

  return (
    <div
      className={className}
      style={{
        position: 'relative',
        width: totalW,
        height: totalH,
      }}
    >
      {normOffsets.map(({ c, r }, i) => {
        let left = c * dx;
        if (r % 2 !== 0) left += dx / 2;
        const top = r * dy;

        return (
          <div
            key={i}
            style={{
              position: 'absolute',
              left,
              top,
              width: w,
              height: h,
              backgroundColor: PIECE_COLORS[name],
              clipPath: 'polygon(50% 0%, 100% 25%, 100% 75%, 50% 100%, 0% 75%, 0% 25%)',
              transition: 'background-color 0.2s',
            }}
          />
        );
      })}
    </div>
  );
}

export default function HexagonalPuzzle() {
  const [selectedDate, setSelectedDate] = useState<number | null>(null);
  const [visiblePieces, setVisiblePieces] = useState(0);
  const [isAnimating, setIsAnimating] = useState(false);
  const [isComplete, setIsComplete] = useState(false);

  const solution = selectedDate ? SOLUTIONS[selectedDate] : null;

  useEffect(() => {
    if (!selectedDate || !solution) {
      setVisiblePieces(0);
      setIsComplete(false);
      return;
    }

    setVisiblePieces(0);
    setIsAnimating(true);
    setIsComplete(false);

    const count = solution.placements.length;
    let step = 0;

    const timer = setInterval(() => {
      step++;
      setVisiblePieces(step);
      if (step >= count) {
        clearInterval(timer);
        setIsAnimating(false);
        setTimeout(() => setIsComplete(true), 100);
      }
    }, 200);

    return () => clearInterval(timer);
  }, [selectedDate, solution]);

  const cellPiece = useMemo(() => {
    const map = new Map<string, string>();
    if (!solution) return map;
    for (let i = 0; i < visiblePieces && i < solution.placements.length; i++) {
      const p = solution.placements[i];
      for (const [r, c] of p.cells) {
        map.set(`${r},${c}`, p.pieceName);
      }
    }
    return map;
  }, [solution, visiblePieces]);

  const handleDateClick = (date: number) => {
    if (isAnimating) return;
    if (date === selectedDate) {
      setSelectedDate(null);
    } else {
      setSelectedDate(date);
    }
  };

  const handleReset = () => {
    setSelectedDate(null);
    setVisiblePieces(0);
    setIsAnimating(false);
    setIsComplete(false);
  };
  
  const boardWidth = (COLS + 0.5) * HEX_WIDTH;
  const boardHeight = (ROWS * Y_OFFSET) + (HEX_HEIGHT * 0.25);

  return (
    <div className={styles.container}>
      <header className={styles.header}>
        <div className={styles.titleRow}>
          <span className={styles.emoji}>⬡</span>
          <h1 className={styles.title}>Hexagonal Puzzle</h1>
        </div>
        <p className={styles.subtitle}>
          {selectedDate
            ? <>Solution for day <strong>{selectedDate}</strong></>
            : 'Select a date. 6 of 7 penthexes cover the 30 cells around it!'}
        </p>
      </header>

      <div className={styles.puzzleWrapper}>
        <div className={styles.gridCard}>
          <div className={styles.gridContainer} style={{ width: boardWidth, height: boardHeight }}>
            {Array.from({ length: ROWS }, (_, r) =>
              Array.from({ length: COLS }, (_, c) => {
                const key = `${r},${c}`;
                // Removed cells (no date) are not part of the board — skip them.
                if (REMOVED_SET.has(key)) return null;
                const date = dateAt(r, c);
                const isBlocked = date === 0;
                const isTarget = date === selectedDate;
                const pieceName = cellPiece.get(key);
                const isCovered = !!pieceName;
                
                let left = c * X_OFFSET;
                if (r % 2 !== 0) left += X_OFFSET / 2; // odd-r shift
                const top = r * Y_OFFSET;

                const hexClasses = [
                  styles.hex,
                  (isBlocked && !isCovered) ? styles.blocked : '',
                  isTarget ? styles.target : '',
                  isCovered ? styles.covered : '',
                  isComplete && isTarget ? styles.targetComplete : '',
                  !selectedDate && !isBlocked ? styles.selectable : '',
                ].filter(Boolean).join(' ');
                
                const customColor = isCovered ? PIECE_COLORS[pieceName!] : undefined;

                return (
                  <div
                    key={key}
                    id={`cell-${r}-${c}`}
                    className={hexClasses}
                    style={{
                      left,
                      top,
                      width: HEX_WIDTH - 2, // -2 for tiny gap
                      height: HEX_HEIGHT - 2,
                      backgroundColor: customColor,
                    }}
                    onClick={() => !isBlocked && date > 0 && handleDateClick(date)}
                  >
                    <div className={styles.hexContent}>
                      {isTarget && (
                        <span className={styles.targetNumber}>{date}</span>
                      )}
                      {!isBlocked && !isCovered && !isTarget && (
                        <span className={styles.dateNumber}>{date}</span>
                      )}
                      {(isBlocked && !isCovered) && (
                        <span className={styles.blockedDot}>·</span>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        <div className={`${styles.infoPanel} ${selectedDate ? styles.infoPanelVisible : ''}`}>
          <div className={styles.legendSection}>
            <h3 className={styles.sectionTitle}>Pieces</h3>
            <div className={styles.piecesList}>
              {PUZZLE_PIECES.map((name) => {
                const isExcluded = solution?.excludedPiece === name;
                const isUsed = solution && !isExcluded;
                return (
                  <div
                    key={name}
                    className={`${styles.pieceItem} ${isExcluded ? styles.pieceExcluded : ''} ${isUsed ? styles.pieceUsed : ''}`}
                  >
                    <PieceShape name={name} scale={0.4} />
                    <span className={styles.pieceName}>Penthex {name}</span>
                    {isExcluded && <span className={styles.excludedBadge}>Unused</span>}
                  </div>
                );
              })}
            </div>
          </div>

          {selectedDate && !isAnimating && (
            <button className={styles.resetButton} onClick={handleReset}>
              <svg width="16" height="16" viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg">
                <path d="M2 8C2 4.686 4.686 2 8 2C10.21 2 12.117 3.214 13.154 5H11V6.5H15.5V2H14V4.1C12.725 2.223 10.517 1 8 1C4.134 1 1 4.134 1 8C1 11.866 4.134 15 8 15C11.24 15 13.966 12.808 14.735 9.834L13.27 9.444C12.657 11.89 10.53 13.5 8 13.5C4.41 13.5 2 11.09 2 8Z" fill="currentColor"/>
              </svg>
              Try Another Date
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
