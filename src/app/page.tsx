import Link from "next/link";
import CalendarPuzzle from "./components/CalendarPuzzle";

export default function Home() {
  return (
    <>
      {/* <nav style={{ position: 'absolute', top: 20, left: 20, zIndex: 100, display: 'flex', gap: '12px' }}>
        <Link href="/checkerboard" style={{
          padding: '8px 16px', background: 'rgba(255,255,255,0.1)', 
          borderRadius: '8px', border: '1px solid rgba(255,255,255,0.2)',
          fontSize: '14px', fontWeight: 600, color: '#f0f0f0', textDecoration: 'none'
        }}>
          ♟️ Checkerboard
        </Link>
        <Link href="/hexagonal" style={{
          padding: '8px 16px', background: 'rgba(255,255,255,0.1)', 
          borderRadius: '8px', border: '1px solid rgba(255,255,255,0.2)',
          fontSize: '14px', fontWeight: 600, color: '#f0f0f0', textDecoration: 'none'
        }}>
          ⬡ Hexagonal
        </Link>
      </nav> */}
      <CalendarPuzzle />
    </>
  );
}
