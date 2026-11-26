import { durationText, hhmm, kmText } from '@/lib/viewer/format';
import type { ViewerSnapshot } from '@/lib/viewer/snapshot';
import { stopStatusText } from '@/lib/viewer/timeline';

export function FinishedSummary({ snap }: { snap: ViewerSnapshot }) {
  const totalS =
    snap.startedAt && snap.finishedAt ? (Date.parse(snap.finishedAt) - Date.parse(snap.startedAt)) / 1000 : null;
  return (
    <div className="grid gap-6 rise rise-2">
      <section aria-labelledby="summary-title" className="grid gap-3">
        <h2 id="summary-title" className="kicker">
          Tóm tắt chuyến đi
        </h2>
        <div className="stats is-4">
          <div>
            <span className="kicker">Xuất phát</span>
            <span className="stat-value">{snap.startedAt ? hhmm(snap.startedAt) : '—'}</span>
          </div>
          <div>
            <span className="kicker">Kết thúc</span>
            <span className="stat-value">{snap.finishedAt ? hhmm(snap.finishedAt) : '—'}</span>
          </div>
          <div>
            <span className="kicker">Tổng quãng đường</span>
            <span className="stat-value">{kmText(snap.progress?.distanceDoneM ?? 0)}</span>
          </div>
          <div>
            <span className="kicker">Tổng thời gian</span>
            <span className="stat-value">{totalS === null ? '—' : durationText(totalS)}</span>
          </div>
        </div>
      </section>
      <hr className="lane" />
      <ol className="milestones card">
        {snap.stops.map((s) => (
          <li key={s.seq} data-testid={`timeline-${s.seq}`} className="is-done">
            <span className="kmpost is-done">{s.seq + 1}</span>
            <div className="milestone-body">
              <p className="milestone-name">{s.name}</p>
              <p className="milestone-meta">{stopStatusText(s, snap)}</p>
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}
