'use client';

import { useEffect, useMemo, useState } from 'react';
import { TripMapLazy } from '@/components/TripMapLazy';
import { channelName, SNAPSHOT_EVENT } from '@/lib/realtime/channel';
import { createSupabaseBrowserClient } from '@/lib/supabase/browser';
import type { LngLat } from '@/lib/types';
import { hhmm, kmText, signalText } from '@/lib/viewer/format';
import { applySnapshot } from '@/lib/viewer/merge';
import type { ViewerSnapshot } from '@/lib/viewer/snapshot';
import { stopStatusText } from '@/lib/viewer/timeline';
import { FinishedSummary } from './FinishedSummary';
import { NotifyButton } from './NotifyButton';

const POLL_MS = 15_000;

export function ViewerClient({ token, geometry, initial }: { token: string; geometry: LngLat[] | null; initial: ViewerSnapshot }) {
  const [snap, setSnap] = useState(initial);
  const [now, setNow] = useState(() => Date.now());
  const [expired, setExpired] = useState(false);

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  // Realtime, chuyển sang polling 15 s khi kênh lỗi
  useEffect(() => {
    const supabase = createSupabaseBrowserClient();
    let disposed = false;
    let gone = false;
    let poll: ReturnType<typeof setInterval> | null = null;
    const refresh = async () => {
      const r = await fetch(`/api/t/${token}`, { cache: 'no-store' }).catch(() => null);
      if (!r || disposed) return;
      if (r.status === 404) {
        gone = true;
        setExpired(true);
        stopPolling();
        return;
      }
      if (!r.ok) return;
      try {
        const next = (await r.json()) as ViewerSnapshot;
        if (!disposed) setSnap((prev) => applySnapshot(prev, next));
      } catch {
        /* phản hồi hỏng — bỏ qua, lần poll sau thử lại */
      }
    };
    const startPolling = () => {
      if (poll || disposed || gone) return;
      void refresh();
      poll = setInterval(refresh, POLL_MS);
    };
    const stopPolling = () => {
      if (poll) clearInterval(poll);
      poll = null;
    };
    const channel = supabase
      .channel(channelName(token))
      .on('broadcast', { event: SNAPSHOT_EVENT }, ({ payload }) => setSnap((prev) => applySnapshot(prev, payload as ViewerSnapshot)))
      .subscribe((status) => {
        if (disposed) return;
        if (status === 'SUBSCRIBED') {
          stopPolling();
          void refresh();
        } else {
          startPolling();
        }
      });
    return () => {
      disposed = true;
      stopPolling();
      void supabase.removeChannel(channel);
    };
  }, [token]);

  const mapStops = useMemo(
    () => initial.stops.map((s) => ({ seq: s.seq, name: s.name, lat: s.lat, lng: s.lng })),
    [initial.stops],
  );
  const p = snap.progress;
  const car = useMemo(
    () => (p && p.lat !== null && p.lng !== null ? { lat: p.lat, lng: p.lng, heading: p.heading } : null),
    [p?.lat, p?.lng, p?.heading], // eslint-disable-line react-hooks/exhaustive-deps
  );

  const expiredBanner = expired && (
    <p role="alert" className="rounded border border-red-300 p-3 text-red-700">
      Link theo dõi này không còn hiệu lực.
    </p>
  );

  if (snap.status === 'finished') {
    return (
      <main className="mx-auto max-w-2xl space-y-4 p-4">
        {expiredBanner}
        <h1 className="text-xl font-semibold">{snap.title}</h1>
        <FinishedSummary snap={snap} />
      </main>
    );
  }

  const signal = signalText(p?.lastFixAt ?? null, now);
  const nextStop = p && p.nextStopSeq !== null ? snap.stops[p.nextStopSeq] : null;

  return (
    <main className="mx-auto max-w-2xl space-y-4 p-4">
      {expiredBanner}
      <header>
        <h1 className="text-xl font-semibold">{snap.title}</h1>
        <p data-testid="signal" className={signal.lost ? 'font-semibold text-red-700' : 'text-sm text-slate-500'}>
          {snap.status === 'planned' ? 'Chưa khởi hành' : signal.text}
        </p>
        {p?.offRoute && <p className="text-amber-700">Xe đang đi khác lộ trình dự kiến</p>}
      </header>
      <NotifyButton token={token} />

      {snap.status === 'active' && p && (
        <dl className="grid grid-cols-2 gap-3 text-sm">
          <div>
            <dt className="label">Đã đi</dt>
            <dd className="text-lg font-semibold">
              {kmText(p.distanceDoneM)} / {kmText(snap.totalDistanceM)}
            </dd>
          </div>
          <div>
            <dt className="label">Tốc độ</dt>
            <dd className="text-lg font-semibold">{p.speedKmh === null ? '--' : Math.round(p.speedKmh)} km/h</dd>
          </div>
          <div>
            <dt className="label">Điểm tiếp theo</dt>
            <dd>
              {nextStop ? `${nextStop.seq + 1}. ${nextStop.name}` : '—'}
              {p.etaNextAt && <b> · {hhmm(p.etaNextAt)}{signal.lost && ' (ước tính)'}</b>}
            </dd>
          </div>
          <div>
            <dt className="label">Dự kiến đến đích</dt>
            <dd className="text-lg font-semibold">
              {p.etaFinalAt ? hhmm(p.etaFinalAt) : '—'}
              {p.etaFinalAt && signal.lost && <span className="text-sm font-normal"> (ước tính, chưa cập nhật)</span>}
            </dd>
          </div>
        </dl>
      )}

      <TripMapLazy geometry={geometry} stops={mapStops} car={car} className="h-[55vh] w-full rounded" />

      <ol className="space-y-2">
        {snap.stops.map((s) => (
          <li key={s.seq} data-testid={`timeline-${s.seq}`} className="flex justify-between gap-2 border-b pb-1">
            <span>
              {s.seq + 1}. {s.name}
            </span>
            <span className="shrink-0 text-sm text-slate-600">{stopStatusText(s, snap)}</span>
          </li>
        ))}
      </ol>
    </main>
  );
}
