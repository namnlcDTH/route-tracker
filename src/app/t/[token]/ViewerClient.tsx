'use client';

import { useEffect, useMemo, useState } from 'react';
import { RouteRibbon } from '@/components/RouteRibbon';
import { TripMapLazy } from '@/components/TripMapLazy';
import { BrandMark } from '@/components/ui/Brand';
import { locateAtDistance, pointOnRoute, type RoutePos } from '@/lib/nav/route-progress';
import { channelName, SNAPSHOT_EVENT } from '@/lib/realtime/channel';
import { cumulativeDistances } from '@/lib/speed/simulator';
import { createSupabaseBrowserClient } from '@/lib/supabase/browser';
import type { LngLat } from '@/lib/types';
import { durationText, hhmm, kmNum, kmText, signalText } from '@/lib/viewer/format';
import { applySnapshot } from '@/lib/viewer/merge';
import type { ViewerSnapshot } from '@/lib/viewer/snapshot';
import { stopStatusText } from '@/lib/viewer/timeline';
import { FinishedSummary } from './FinishedSummary';
import { NotifyButton } from './NotifyButton';

const POLL_MS = 15_000;

export function ViewerClient({
  token,
  geometry,
  stopAtM,
  initial,
}: {
  token: string;
  geometry: LngLat[] | null;
  /** Quãng đường từ đầu tuyến tới từng điểm dừng (m), theo seq; rỗng khi chuyến đã xong. */
  stopAtM: number[];
  initial: ViewerSnapshot;
}) {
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
  const cum = useMemo(() => (geometry && geometry.length > 1 ? cumulativeDistances(geometry) : null), [geometry]);
  // Xe đang bám tuyến: đặt trên đường theo quãng đã đi (quy tỉ lệ sang tuyến giản lược) và xoá phần đã đi.
  const onRoutePos: RoutePos | null = useMemo(() => {
    if (!cum || !p || p.offRoute || p.lat === null || snap.totalDistanceM <= 0) return null;
    const along = (p.distanceDoneM / snap.totalDistanceM) * cum[cum.length - 1];
    return locateAtDistance(cum, along);
  }, [cum, p?.distanceDoneM, p?.offRoute, p?.lat, snap.totalDistanceM]); // eslint-disable-line react-hooks/exhaustive-deps
  const car = useMemo(() => {
    if (!p || p.lat === null || p.lng === null) return null;
    const at = onRoutePos && geometry ? pointOnRoute(geometry, onRoutePos) : { lat: p.lat, lng: p.lng };
    return { lat: at.lat, lng: at.lng, heading: p.heading };
  }, [onRoutePos, geometry, p?.lat, p?.lng, p?.heading]); // eslint-disable-line react-hooks/exhaustive-deps

  const expiredBanner = expired && (
    <p role="alert" className="note is-bad">
      Link theo dõi này không còn hiệu lực.
    </p>
  );

  if (snap.status === 'finished') {
    return (
      <main className="shell viewer-finished">
        <ViewerBrand />
        {expiredBanner}
        <header className="rise grid gap-3">
          <span className="pill is-finished">Đã đến nơi</span>
          <h1 className="display text-[clamp(36px,5vw,56px)]">{snap.title}</h1>
        </header>
        <FinishedSummary snap={snap} />
      </main>
    );
  }

  const signal = signalText(p?.lastFixAt ?? null, now);
  const nextStop = p && p.nextStopSeq !== null ? snap.stops[p.nextStopSeq] : null;
  const active = snap.status === 'active' && p !== null;
  const ribbonStops = snap.stops.map((s) => ({ seq: s.seq, atM: stopAtM[s.seq] ?? 0 }));
  const remainingM = p ? Math.max(0, snap.totalDistanceM - p.distanceDoneM) : snap.totalDistanceM;

  return (
    <div className="viewer">
      <div className="viewer-map">
        <TripMapLazy geometry={geometry} progress={onRoutePos} stops={mapStops} car={car} nextStopSeq={p?.nextStopSeq ?? null} className="h-full w-full" />
      </div>

      <main className="viewer-panel">
        <ViewerBrand />
        {expiredBanner}

        <header className="grid gap-3">
          <span className={`pill is-${snap.status}`}>{snap.status === 'active' ? 'Đang trên đường' : 'Chưa khởi hành'}</span>
          <h1 className="display text-[clamp(32px,4.5vw,44px)]">{snap.title}</h1>
          {snap.status === 'active' && (
            <p data-testid="signal" className={`signal ${signal.lost ? 'is-lost' : p?.lastFixAt ? 'is-live' : ''}`}>
              {signal.text}
            </p>
          )}
          {snap.status === 'planned' && (
            <p data-testid="signal" className="signal">
              Chưa khởi hành
            </p>
          )}
          {p?.offRoute && <p className="note is-warn">Xe đang đi khác lộ trình dự kiến.</p>}
        </header>

        {active ? (
          <section className="eta" aria-label="Dự kiến đến đích">
            <span className="kicker">Dự kiến đến đích</span>
            <span className="eta-time num">{p.etaFinalAt ? hhmm(p.etaFinalAt) : '--:--'}</span>
            <span className="muted text-sm">
              còn {kmText(remainingM)}
              {p.etaFinalAt && signal.lost && ' · ước tính, chưa cập nhật'}
            </span>
          </section>
        ) : (
          <section className="eta" aria-label="Lịch trình">
            <span className="kicker">{snap.plannedStartAt ? 'Dự kiến xuất phát' : 'Tổng quãng đường'}</span>
            <span className="eta-time num">{snap.plannedStartAt ? hhmm(snap.plannedStartAt) : kmText(snap.totalDistanceM)}</span>
            <span className="muted text-sm">
              {kmText(snap.totalDistanceM)} · khoảng {durationText(snap.totalDurationS)} chạy xe
            </span>
          </section>
        )}

        {active && nextStop && (
          <section className="nextstop" aria-label="Điểm tiếp theo">
            <span className="kmpost is-next">{nextStop.seq + 1}</span>
            <div className="min-w-0">
              <span className="kicker">Điểm tiếp theo</span>
              <p className="nextstop-name">{nextStop.name}</p>
            </div>
            {p.etaNextAt && (
              <span className="nextstop-eta num">
                {hhmm(p.etaNextAt)}
                {signal.lost && <small> ước tính</small>}
              </span>
            )}
          </section>
        )}

        {active && (
          <div className="stats">
            <div>
              <span className="kicker">Đã đi</span>
              <span className="stat-value">
                {kmNum(p.distanceDoneM)}
                <small>/ {kmText(snap.totalDistanceM)}</small>
              </span>
            </div>
            <div>
              <span className="kicker">Tốc độ</span>
              <span className="stat-value">
                {p.speedKmh === null ? '--' : Math.round(p.speedKmh)}
                <small>km/h</small>
              </span>
            </div>
          </div>
        )}

        <RouteRibbon
          stops={ribbonStops}
          totalM={snap.totalDistanceM}
          doneM={active ? p.distanceDoneM : null}
          nextSeq={p?.nextStopSeq ?? null}
        />

        <NotifyButton token={token} />

        <section aria-labelledby="timeline-title">
          <h2 id="timeline-title" className="kicker mb-1">
            Lịch trình
          </h2>
          <ol className="milestones">
            {snap.stops.map((s) => {
              const done = p?.nextStopSeq !== null && p?.nextStopSeq !== undefined && s.seq < p.nextStopSeq;
              const next = s.seq === p?.nextStopSeq;
              return (
                <li key={s.seq} data-testid={`timeline-${s.seq}`} className={done ? 'is-done' : ''}>
                  <span className={`kmpost ${done ? 'is-done' : next ? 'is-next' : ''}`}>{s.seq + 1}</span>
                  <div className="milestone-body">
                    <p className="milestone-name">{s.name}</p>
                    <p className="milestone-meta">{stopStatusText(s, snap)}</p>
                  </div>
                </li>
              );
            })}
          </ol>
        </section>
      </main>
    </div>
  );
}

function ViewerBrand() {
  return (
    <div className="viewer-brand">
      <BrandMark className="h-6 w-6" />
      <span className="kicker">Theo dõi chuyến đi</span>
    </div>
  );
}
