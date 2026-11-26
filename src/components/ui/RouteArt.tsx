/** Hình trang trí: một tuyến đường uốn qua các cột mốc, tự vẽ ra khi vào trang. */
export function RouteArt({ className = '' }: { className?: string }) {
  const posts: [number, number][] = [
    [40, 300],
    [178, 196],
    [330, 236],
    [452, 92],
  ];
  const d = 'M40 300 C 90 300, 110 200, 178 196 S 280 250, 330 236 S 400 110, 452 92';
  return (
    <svg className={`route-art ${className}`} viewBox="0 0 520 360" aria-hidden="true">
      <defs>
        <linearGradient id="ra-fade" x1="0" x2="1">
          <stop offset="0" stopColor="#ffb627" stopOpacity="0.35" />
          <stop offset="1" stopColor="#ffb627" />
        </linearGradient>
      </defs>
      {/* lưới toạ độ mờ như bản đồ giấy */}
      <g stroke="rgba(255,255,255,.05)">
        {Array.from({ length: 9 }, (_, i) => (
          <line key={`v${i}`} x1={i * 65} y1="0" x2={i * 65} y2="360" />
        ))}
        {Array.from({ length: 6 }, (_, i) => (
          <line key={`h${i}`} x1="0" y1={i * 72} x2="520" y2={i * 72} />
        ))}
      </g>
      <path d={d} fill="none" stroke="#1d232c" strokeWidth="22" strokeLinecap="round" />
      <path className="route-art-line" d={d} fill="none" stroke="url(#ra-fade)" strokeWidth="5" strokeLinecap="round" pathLength={1} />
      {posts.map(([x, y], i) => {
        const last = i === posts.length - 1;
        return (
          <g key={i} className="route-art-post" style={{ animationDelay: `${300 + i * 320}ms` }}>
            <rect x={x - 15} y={y - 15} width="30" height="30" rx="7" fill={last ? '#ffb627' : '#12171e'} stroke="#ffb627" strokeWidth="2.5" />
            <text
              x={x}
              y={y + 6}
              textAnchor="middle"
              fontFamily="var(--font-drive-display)"
              fontWeight="700"
              fontSize="17"
              fill={last ? '#1a1203' : '#ece8df'}
            >
              {i + 1}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
