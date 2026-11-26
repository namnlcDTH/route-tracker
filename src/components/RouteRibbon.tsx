import { kmText } from '@/lib/viewer/format';

export interface RibbonStop {
  seq: number;
  /** Quãng đường từ đầu tuyến tới điểm này (m). */
  atM: number;
}

/**
 * Dải tuyến kiểu bản đồ dải: vạch điểm dừng đặt theo km thật, phần đã đi tô hổ phách.
 * doneM = null: chưa chạy (không vẽ xe).
 */
export function RouteRibbon({
  stops,
  totalM,
  doneM,
  nextSeq,
}: {
  stops: RibbonStop[];
  totalM: number;
  doneM: number | null;
  nextSeq: number | null;
}) {
  const pct = (m: number) => (totalM > 0 ? Math.min(100, Math.max(0, (m / totalM) * 100)) : 0);
  const done = doneM === null ? 0 : pct(doneM);
  const label = doneM === null ? `Tuyến dài ${kmText(totalM)}, ${stops.length} điểm` : `Đã đi ${kmText(doneM)} trên ${kmText(totalM)}`;
  return (
    <div className="drv-ribbon" role="img" aria-label={label}>
      <div className="drv-ribbon-track">
        <div className="drv-ribbon-fill" style={{ width: `${done}%` }} />
        {stops.map((s) => (
          <span
            key={s.seq}
            className={`drv-ribbon-tick ${nextSeq !== null && s.seq < nextSeq ? 'is-done' : ''} ${s.seq === nextSeq ? 'is-next' : ''}`}
            style={{ left: `${pct(s.atM)}%` }}
          >
            {s.seq + 1}
          </span>
        ))}
        {doneM !== null && <span className="drv-ribbon-car" style={{ left: `${done}%` }} />}
      </div>
      <div className="drv-ribbon-scale">
        <span>0 km</span>
        <span>{kmText(totalM)}</span>
      </div>
    </div>
  );
}
