'use client';

import { useState, useEffect, useMemo } from 'react';
import styles from './CalendarPuzzle.module.css';
import { SOLUTIONS, PUZZLE_PIECES, PIECE_SHAPES } from '../lib/precomputed';

/* ─── Piece color map ─── */
const PIECE_COLORS: Record<string, string> = {
  F: '#ff6b9d',
  I: '#a78bfa',
  L: '#67e8f9',
  N: '#4ade80',
  P: '#fbbf24',
  T: '#fb923c',
  U: '#818cf8',
  Y: '#34d399',
};

const PIECE_COLORS_GLOW: Record<string, string> = {
  F: 'rgba(255, 107, 157, 0.45)',
  I: 'rgba(167, 139, 250, 0.45)',
  L: 'rgba(103, 232, 249, 0.45)',
  N: 'rgba(74, 222, 128, 0.45)',
  P: 'rgba(251, 191, 36, 0.45)',
  T: 'rgba(251, 146, 60, 0.45)',
  U: 'rgba(129, 140, 248, 0.45)',
  Y: 'rgba(52, 211, 153, 0.45)',
};

const ROWS = 6;
const COLS = 6;

/* ─── Grid helpers ─── */
function dateAt(r: number, c: number): number {
  const idx = r * COLS + c;
  return idx < 31 ? idx + 1 : 0;
}

/* ─── Small piece shape renderer ─── */
function PieceShape({ name, size = 14, className }: { name: string; size?: number; className?: string }) {
  const shape = PIECE_SHAPES[name];
  if (!shape) return null;

  const maxR = Math.max(...shape.map(([r]) => r)) + 1;
  const maxC = Math.max(...shape.map(([, c]) => c)) + 1;
  const filled = new Set(shape.map(([r, c]) => `${r},${c}`));

  return (
    <div
      className={className}
      style={{
        display: 'inline-grid',
        gridTemplateColumns: `repeat(${maxC}, ${size}px)`,
        gridTemplateRows: `repeat(${maxR}, ${size}px)`,
        gap: 2,
      }}
    >
      {Array.from({ length: maxR * maxC }, (_, i) => {
        const r = Math.floor(i / maxC);
        const c = i % maxC;
        const isFilled = filled.has(`${r},${c}`);
        return (
          <div
            key={i}
            style={{
              width: size,
              height: size,
              borderRadius: size > 10 ? 3 : 2,
              backgroundColor: isFilled ? PIECE_COLORS[name] : 'transparent',
              transition: 'background-color 0.2s',
            }}
          />
        );
      })}
    </div>
  );
}

/* ─── Main component ─── */
export default function CalendarPuzzle() {
  const [selectedDate, setSelectedDate] = useState<number | null>(null);
  const [visiblePieces, setVisiblePieces] = useState(0);
  const [isAnimating, setIsAnimating] = useState(false);
  const [isComplete, setIsComplete] = useState(false);

  const solution = selectedDate ? SOLUTIONS[selectedDate] : null;

  /* Staggered animation when a date is selected */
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

  /* Build cell → pieceName map from current animation state */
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
      {/* ─── Header ─── */}
      <header className={styles.header}>
        <div className={styles.titleRow}>
          <span className={styles.emoji}>🗓️</span>
          <h1 className={styles.title}>Calendar Puzzle</h1>
        </div>
        <p className={styles.subtitle}>
          {selectedDate
            ? <>Solution for day <strong>{selectedDate}</strong></>
            : 'Select a date to reveal how 7 pentomino pieces cover the grid'}
        </p>
      </header>

      {/* ─── Main puzzle area ─── */}
      <div className={styles.puzzleWrapper}>
        <div className={styles.gridCard}>
          <div className={styles.grid} id="puzzle-grid">
            {Array.from({ length: ROWS }, (_, r) =>
              Array.from({ length: COLS }, (_, c) => {
                const date = dateAt(r, c);
                const isBlocked = date === 0;
                const isTarget = date === selectedDate;
                const key = `${r},${c}`;
                const pieceName = cellPiece.get(key);
                const isCovered = !!pieceName;

                const cellClasses = [
                  styles.cell,
                  (isBlocked && !isCovered) ? styles.blocked : '',
                  isTarget ? styles.target : '',
                  isCovered ? styles.covered : '',
                  isComplete && isTarget ? styles.targetComplete : '',
                  !selectedDate && !isBlocked ? styles.selectable : '',
                ].filter(Boolean).join(' ');

                return (
                  <div
                    key={key}
                    id={`cell-${r}-${c}`}
                    className={cellClasses}
                    style={
                      isCovered
                        ? ({
                            '--cell-color': PIECE_COLORS[pieceName!],
                            '--cell-glow': PIECE_COLORS_GLOW[pieceName!],
                            backgroundColor: PIECE_COLORS[pieceName!],
                          } as React.CSSProperties)
                        : undefined
                    }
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

        {/* ─── Info panel ─── */}
        <div className={`${styles.infoPanel} ${selectedDate ? styles.infoPanelVisible : ''}`}>
          {/* Pieces legend */}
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
                    <PieceShape name={name} size={12} />
                    <span className={styles.pieceName}>{name}</span>
                    {isExcluded && <span className={styles.excludedBadge}>Unused</span>}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Reset button */}
          {selectedDate && !isAnimating && (
            <button className={styles.resetButton} onClick={handleReset} id="reset-button">
              <svg width="16" height="16" viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg">
                <path d="M2 8C2 4.686 4.686 2 8 2C10.21 2 12.117 3.214 13.154 5H11V6.5H15.5V2H14V4.1C12.725 2.223 10.517 1 8 1C4.134 1 1 4.134 1 8C1 11.866 4.134 15 8 15C11.24 15 13.966 12.808 14.735 9.834L13.27 9.444C12.657 11.89 10.53 13.5 8 13.5C4.41 13.5 2 11.09 2 8Z" fill="currentColor"/>
              </svg>
              Try Another Date
            </button>
          )}
        </div>
      </div>

      {/* ─── How it works ─── */}
      <div className={styles.howItWorks}>
        <h3 className={styles.sectionTitle}>How It Works</h3>
        <div className={styles.steps}>
          <div className={styles.step}>
            <div className={styles.stepNumber}>1</div>
            <p>Pick any date from <strong>1</strong> to <strong>31</strong></p>
          </div>
          <div className={styles.stepDivider}>→</div>
          <div className={styles.step}>
            <div className={styles.stepNumber}>2</div>
            <p><strong>7 of 8</strong> pentomino pieces cover the grid</p>
          </div>
          <div className={styles.stepDivider}>→</div>
          <div className={styles.step}>
            <div className={styles.stepNumber}>3</div>
            <p>Only your <strong>chosen date</strong> stays visible</p>
          </div>
        </div>
      </div>
    </div>
  );
}
