import Link from 'next/link';

/** Biểu tượng: một đoạn đường cong với hai cột mốc, nét hổ phách. */
export function BrandMark({ className = 'brand-mark' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 32 32" aria-hidden="true">
      <rect x="1" y="1" width="30" height="30" rx="8" fill="#12171e" stroke="rgba(255,255,255,.14)" />
      <path d="M8 24c0-6 16-4 16-11 0-3-2-5-5-5" fill="none" stroke="#ffb627" strokeWidth="2.6" strokeLinecap="round" />
      <path d="M8 24c0-6 16-4 16-11" fill="none" stroke="#0b0e12" strokeWidth="0.9" strokeDasharray="2 2.4" />
      <rect x="5.5" y="21.5" width="5" height="5" rx="1.2" fill="#ffb627" />
      <rect x="16.5" y="5.5" width="5" height="5" rx="1.2" fill="#12171e" stroke="#ffb627" strokeWidth="1.6" />
    </svg>
  );
}

export function TopBar({ children }: { children?: React.ReactNode }) {
  return (
    <header className="topbar">
      <Link href="/" className="brand" aria-label="Route Tracker — trang chủ">
        <BrandMark />
        <span className="brand-word">
          Route<b>/</b>Tracker
        </span>
      </Link>
      {children && <nav className="flex items-center gap-2">{children}</nav>}
    </header>
  );
}
