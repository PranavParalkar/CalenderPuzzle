'use client';

import { useState, useEffect, useMemo } from 'react';
import styles from './CheckerboardPuzzle.module.css';
import { SOLUTIONS, PUZZLE_PIECES, B_HEAVY_PIECES, PIECE_SHAPES } from '../lib/precomputed-checkerboard';

const ROWS = 6;
const COLS = 6;

function dateAt(r: number, c: number): number {
  const idx = r * COLS + c;
  return idx < 31 ? idx + 1 : 0;
}

const PIECE_COLORS: Record<string, string> = {
  F: 'rgba(255, 107, 157, 0.2)',
  I: 'rgba(167, 139, 250, 0.2)',
  L: 'rgba(103, 232, 249, 0.2)',
  N: 'rgba(74, 222, 128, 0.2)',
  P: 'rgba(251, 191, 36, 0.2)',
  T: 'rgba(251, 146, 60, 0.2)',
  U: 'rgba(129, 140, 248, 0.2)',
  Y: 'rgba(52, 211, 153, 0.2)',
};

/* ─── Small piece shape renderer ─── */
function PieceShape({ name, size = 14, className }: { name: string; size?: number; className?: string }) {
  const shape = PIECE_SHAPES[name];
  if (!shape) return null;

  const maxR = Math.max(...shape.map(([r]) => r)) + 1;
  const maxC = Math.max(...shape.map(([, c]) => c)) + 1;
  const filled = new Set(shape.map(([r, c]) => `${r},${c}`));

  // Determine baseline parity to correctly render the B-heavy/W-heavy checkerboard pattern
  let evenCount = 0;
  for (const [r, c] of shape) {
    if ((r + c) % 2 === 0) evenCount++;
  }
  
  const isBHeavyAssigned = B_HEAVY_PIECES.includes(name as any);
  // If piece is assigned B-heavy, it must have 3 Black cells. 
  // If evenCount === 3, Even = Black. If evenCount === 2, Odd = Black.
  const evenIsBlack = isBHeavyAssigned ? (evenCount === 3) : (evenCount === 2);

  return (
    <div
      className={className}
      style={{
        display: 'inline-grid',
        gridTemplateColumns: `repeat(${maxC}, ${size}px)`,
        gridTemplateRows: `repeat(${maxR}, ${size}px)`,
      }}
    >
      {Array.from({ length: maxR * maxC }, (_, i) => {
        const r = Math.floor(i / maxC);
        const c = i % maxC;
        const key = `${r},${c}`;
        const isFilled = filled.has(key);
        
        const isEven = (r + c) % 2 === 0;
        const isBlack = evenIsBlack ? isEven : !isEven;
        
        // Find outer borders for the piece preview
        const hasTop = filled.has(`${r-1},${c}`);
        const hasBottom = filled.has(`${r+1},${c}`);
        const hasLeft = filled.has(`${r},${c-1}`);
        const hasRight = filled.has(`${r},${c+1}`);

        return (
          <div
            key={i}
            style={{
              width: size,
              height: size,
              backgroundColor: isFilled ? (isBlack ? '#1a1a1a' : '#f0f0f0') : 'transparent',
              borderTop: isFilled && !hasTop ? '1px solid #666' : 'none',
              borderBottom: isFilled && !hasBottom ? '1px solid #666' : 'none',
              borderLeft: isFilled && !hasLeft ? '1px solid #666' : 'none',
              borderRight: isFilled && !hasRight ? '1px solid #666' : 'none',
              boxSizing: 'border-box'
            }}
          />
        );
      })}
    </div>
  );
}

export default function CheckerboardPuzzle() {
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

  return (
    <div className={styles.container}>
      <header className={styles.header}>
        <div className={styles.titleRow}>
          <span className={styles.emoji}>🏁</span>
          <h1 className={styles.title}>Checkerboard Puzzle</h1>
        </div>
        <p className={styles.subtitle}>
          {selectedDate
            ? <>Solution for day <strong>{selectedDate}</strong></>
            : 'Select a date. The pieces will form a perfect checkerboard!'}
        </p>
      </header>

      <div className={styles.puzzleWrapper}>
        <div className={styles.gridCard}>
          <div className={styles.grid}>
            {Array.from({ length: ROWS }, (_, r) =>
              Array.from({ length: COLS }, (_, c) => {
                const date = dateAt(r, c);
                const isBlocked = date === 0;
                const isTarget = date === selectedDate;
                const key = `${r},${c}`;
                const pieceName = cellPiece.get(key);
                const isCovered = !!pieceName;
                
                const isBlackBoard = (r + c) % 2 === 0;

                // Determine outer borders of the placed piece
                const topPiece = cellPiece.get(`${r-1},${c}`);
                const bottomPiece = cellPiece.get(`${r+1},${c}`);
                const leftPiece = cellPiece.get(`${r},${c-1}`);
                const rightPiece = cellPiece.get(`${r},${c+1}`);
                
                const showTopBorder = isCovered && topPiece !== pieceName;
                const showBottomBorder = isCovered && bottomPiece !== pieceName;
                const showLeftBorder = isCovered && leftPiece !== pieceName;
                const showRightBorder = isCovered && rightPiece !== pieceName;

                const cellClasses = [
                  styles.cell,
                  (isBlocked && !isCovered) ? styles.blocked : '',
                  isTarget ? styles.target : '',
                  isCovered ? styles.covered : '',
                  isComplete && isTarget ? styles.targetComplete : '',
                  !selectedDate && !isBlocked ? styles.selectable : '',
                  isBlackBoard ? styles.boardBlack : styles.boardWhite
                ].filter(Boolean).join(' ');

                // 3D physical block styling
                const gapColor = '#0a0a1a'; // Matches the background
                const borderSize = '4px';
                
                const bTop = showTopBorder ? `${borderSize} solid ${gapColor}` : undefined;
                const bBottom = showBottomBorder ? `${borderSize} solid ${gapColor}` : undefined;
                const bLeft = showLeftBorder ? `${borderSize} solid ${gapColor}` : undefined;
                const bRight = showRightBorder ? `${borderSize} solid ${gapColor}` : undefined;

                const borderTopLeftRadius = (showTopBorder && showLeftBorder) ? '12px' : '0px';
                const borderTopRightRadius = (showTopBorder && showRightBorder) ? '12px' : '0px';
                const borderBottomLeftRadius = (showBottomBorder && showLeftBorder) ? '12px' : '0px';
                const borderBottomRightRadius = (showBottomBorder && showRightBorder) ? '12px' : '0px';

                return (
                  <div
                    key={key}
                    id={`cell-${r}-${c}`}
                    className={cellClasses}
                    style={{
                      backgroundColor: isCovered ? (isBlackBoard ? '#2a2a30' : '#f4f4f4') : undefined,
                      borderTop: bTop,
                      borderBottom: bBottom,
                      borderLeft: bLeft,
                      borderRight: bRight,
                      borderTopLeftRadius: isCovered ? borderTopLeftRadius : undefined,
                      borderTopRightRadius: isCovered ? borderTopRightRadius : undefined,
                      borderBottomLeftRadius: isCovered ? borderBottomLeftRadius : undefined,
                      borderBottomRightRadius: isCovered ? borderBottomRightRadius : undefined,
                      // Add a subtle inner shadow to make blocks look 3D
                      boxShadow: isCovered ? 'inset 0 0 8px rgba(0,0,0,0.1)' : undefined,
                    }}
                    onClick={() => !isBlocked && date > 0 && handleDateClick(date)}
                  >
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
                    <PieceShape name={name} size={14} />
                    <span className={styles.pieceName}>Piece {name}</span>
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
