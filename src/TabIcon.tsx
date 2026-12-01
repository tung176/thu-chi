// Biểu tượng của thanh tab dưới, vẽ bằng nét trong khung 24 x 24.
const PATHS = {
  entry: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 8v8M8 12h8',
  days: 'M4 6h16v14H4V6zm0 4h16M8 3v5M16 3v5M8 14h2M14 14h2',
  fee: 'M13 3 5 14h6l-1 7 8-11h-6l1-7z',
  overview: 'M12 3a9 9 0 1 0 9 9h-9V3zM16 3.9A9 9 0 0 1 20.1 8H16V3.9z',
  table: 'M4 5h16v14H4V5zm0 5h16M4 14.5h16M10 10v9',
  // Ba thanh trượt
  settings: 'M4 7h9M17 7h3M4 12h3M11 12h9M4 17h11M19 17h1M15 5v4M9 10v4M17 15v4',
}

export function TabIcon({ name }: { name: keyof typeof PATHS }) {
  return (
    <svg viewBox="0 0 24 24" width="21" height="21" aria-hidden="true">
      <path d={PATHS[name]} fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}
