'use client';

import { get, set } from 'idb-keyval';
import { useEffect, useRef, useState } from 'react';
import type { PositionsResponse } from '@/lib/api-types';
import type { TripStatus } from '@/lib/db/mappers';
import { createPositionQueue } from '@/lib/driver/queue';
import { shouldRecord, type Fix } from '@/lib/driver/sampler';
import { flushOnce } from '@/lib/driver/sender';
import { keepScreenOn } from '@/lib/driver/wake-lock';
import { kmText } from '@/lib/viewer/format';

type GeoProblem = null | 'denied' | 'unavailable';
const GEO_OPTS: PositionOptions = { enableHighAccuracy: true, maximumAge: 0, timeout: 20_000 };

function GeoHelp() {
  return (
    <div className="rounded border border-red-300 p-3 text-sm">
      <p className="font-semibold text-red-700">Trình duyệt đang chặn quyền vị trí.</p>
      <p>
        <b>iPhone (Safari):</b> Cài đặt → Quyền riêng tư &amp; Bảo mật → Dịch vụ định vị → bật, rồi Cài đặt → Safari →
        Vị trí → Hỏi hoặc Cho phép. Sau đó tải lại trang.
      </p>
      <p>
        <b>Android (Chrome):</b> bấm biểu tượng bên trái thanh địa chỉ → Quyền → Vị trí → Cho phép. Sau đó tải lại
        trang.
      </p>
    </div>
  );
}

export function DriverConsole({ tripId, title, initialStatus }: { tripId: string; title: string; initialStatus: TripStatus }) {
  const [status, setStatus] = useState<TripStatus>(initialStatus);
  const [gpsSpeedKmh, setGpsSpeedKmh] = useState<number | null>(null);
  const [pending, setPending] = useState(0);
  const [lastSentAt, setLastSentAt] = useState<number | null>(null);
  const [server, setServer] = useState<PositionsResponse | null>(null);
  const [geoProblem, setGeoProblem] = useState<GeoProblem>(null);
  const [wakeLockWarning, setWakeLockWarning] = useState(false);
  const [confirmFinish, setConfirmFinish] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const queueRef = useRef(createPositionQueue(tripId, { get, set: (k, v) => set(k, v) }));
  const lastFixRef = useRef<Fix | null>(null);

  // Lấy GPS khi chuyến đang chạy
  useEffect(() => {
    if (status !== 'active') return;
    if (!('geolocation' in navigator)) {
      setGeoProblem('unavailable');
      return;
    }
    const queue = queueRef.current;
    const onPos = (pos: GeolocationPosition) => {
      setGeoProblem(null);
      const c = pos.coords;
      setGpsSpeedKmh(c.speed !== null ? c.speed * 3.6 : null);
      const fix: Fix = { lat: c.latitude, lng: c.longitude, recordedAtMs: pos.timestamp };
      if (!shouldRecord(lastFixRef.current, fix)) return;
      lastFixRef.current = fix;
      void queue
        .push({
          lat: c.latitude,
          lng: c.longitude,
          speedMps: c.speed !== null && c.speed >= 0 ? c.speed : null,
          heading: c.heading !== null && !Number.isNaN(c.heading) ? c.heading : null,
          accuracyM: c.accuracy,
          recordedAt: new Date(pos.timestamp).toISOString(),
        })
        .then(setPending);
    };
    const onErr = (e: GeolocationPositionError) =>
      setGeoProblem(e.code === e.PERMISSION_DENIED ? 'denied' : 'unavailable');

    const watchId = navigator.geolocation.watchPosition(onPos, onErr, GEO_OPTS);
    const heartbeat = setInterval(() => navigator.geolocation.getCurrentPosition(onPos, onErr, GEO_OPTS), 30_000);
    const release = keepScreenOn(() => setWakeLockWarning(true));
    return () => {
      navigator.geolocation.clearWatch(watchId);
      clearInterval(heartbeat);
      release();
    };
  }, [status]);

  // Gửi hàng đợi mỗi 3 giây
  useEffect(() => {
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    const queue = queueRef.current;
    const tick = async () => {
      if (navigator.onLine) {
        const r = await flushOnce(queue, tripId);
        if (r.kind === 'sent') {
          setServer(r.body);
          setLastSentAt(Date.now());
        }
        if (r.kind === 'stopped') setError('Chuyến không còn ở trạng thái đang chạy.');
      }
      setPending(await queue.size());
      if (!stopped) timer = setTimeout(tick, 3000);
    };
    void tick();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [tripId]);

  const start = async () => {
    setBusy(true);
    setError(null);
    const res = await fetch(`/api/trips/${tripId}/start`, { method: 'POST' });
    setBusy(false);
    if (res.ok) setStatus('active');
    else setError((await res.json().catch(() => ({}))).message ?? 'Không bắt đầu được chuyến.');
  };

  const finish = async () => {
    if (!confirmFinish) {
      setConfirmFinish(true);
      setTimeout(() => setConfirmFinish(false), 5000);
      return;
    }
    setBusy(true);
    for (let i = 0; i < 5 && (await queueRef.current.size()) > 0; i++) {
      const r = await flushOnce(queueRef.current, tripId);
      if (r.kind === 'retry') break;
    }
    const res = await fetch(`/api/trips/${tripId}/finish`, { method: 'POST' });
    setBusy(false);
    setConfirmFinish(false);
    if (res.ok) setStatus('finished');
    else setError((await res.json().catch(() => ({}))).message ?? 'Không kết thúc được chuyến.');
  };

  const speed = gpsSpeedKmh ?? server?.progress.speedKmh ?? null;
  const nextStop = server?.nextStop;

  return (
    <main className="mx-auto max-w-md space-y-4 p-4">
      <h1 className="text-lg font-semibold">{title}</h1>

      {status === 'planned' && (
        <button onClick={start} disabled={busy} className="btn-primary w-full">
          Bắt đầu chuyến
        </button>
      )}

      {status === 'active' && (
        <>
          <div className="text-center">
            <div className="text-7xl font-bold tabular-nums" data-testid="speed">
              {speed === null ? '--' : Math.round(speed)}
            </div>
            <div>km/h</div>
          </div>
          <div className="rounded border p-3">
            {server?.atFinalStop ? (
              <p className="font-semibold">Bạn đã đến nơi — Kết thúc chuyến?</p>
            ) : nextStop ? (
              <p>
                Điểm tiếp theo: <b>{nextStop.seq + 1}. {nextStop.name}</b> — còn {kmText(nextStop.remainingM)}
              </p>
            ) : (
              <p>Đang chờ vị trí đầu tiên…</p>
            )}
            {server?.progress.offRoute && <p className="text-amber-700">Đang lệch khỏi lộ trình</p>}
          </div>
          <p data-testid="send-status" className="text-sm">
            {pending === 0
              ? `Đã gửi${lastSentAt ? ` lúc ${new Date(lastSentAt).toLocaleTimeString('vi-VN')}` : ''}`
              : `Đang chờ gửi ${pending} điểm`}
          </p>
          {wakeLockWarning && <p className="text-amber-700">Giữ màn hình bật trong suốt chuyến đi.</p>}
          {geoProblem === 'denied' && <GeoHelp />}
          {geoProblem === 'unavailable' && <p className="text-red-700">Không lấy được vị trí GPS. Kiểm tra GPS của máy.</p>}
          <button onClick={finish} disabled={busy} className={`${confirmFinish ? 'btn-danger' : 'btn-secondary'} w-full`}>
            {confirmFinish ? 'Bấm lần nữa để kết thúc' : 'Kết thúc chuyến'}
          </button>
        </>
      )}

      {status === 'finished' && <p>Chuyến đã kết thúc.</p>}
      {error && <p className="text-red-700">{error}</p>}
    </main>
  );
}
