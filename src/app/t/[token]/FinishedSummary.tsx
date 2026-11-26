import { durationText, hhmm, kmText } from '@/lib/viewer/format';
import type { ViewerSnapshot } from '@/lib/viewer/snapshot';
import { stopStatusText } from '@/lib/viewer/timeline';

export function FinishedSummary({ snap }: { snap: ViewerSnapshot }) {
  const totalS =
    snap.startedAt && snap.finishedAt ? (Date.parse(snap.finishedAt) - Date.parse(snap.startedAt)) / 1000 : null;
  return (
    <section className="space-y-3">
      <h2 className="text-lg font-semibold">Tóm tắt chuyến đi</h2>
      <dl className="grid grid-cols-2 gap-2 text-sm">
        <dt className="label">Xuất phát</dt>
        <dd>{snap.startedAt ? hhmm(snap.startedAt) : '—'}</dd>
        <dt className="label">Kết thúc</dt>
        <dd>{snap.finishedAt ? hhmm(snap.finishedAt) : '—'}</dd>
        <dt className="label">Tổng quãng đường</dt>
        <dd>{kmText(snap.progress?.distanceDoneM ?? 0)}</dd>
        <dt className="label">Tổng thời gian</dt>
        <dd>{totalS === null ? '—' : durationText(totalS)}</dd>
      </dl>
      <ol className="space-y-1">
        {snap.stops.map((s) => (
          <li key={s.seq} data-testid={`timeline-${s.seq}`} className="flex justify-between gap-2 border-b pb-1">
            <span>
              {s.seq + 1}. {s.name}
            </span>
            <span className="shrink-0 text-sm text-slate-600">{stopStatusText(s, snap)}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}
