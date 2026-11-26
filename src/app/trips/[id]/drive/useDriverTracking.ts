'use client';

import { get, set } from 'idb-keyval';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { PositionsResponse } from '@/lib/api-types';
import type { TripStatus } from '@/lib/db/mappers';
import { toPositionInput } from '@/lib/driver/position';
import { createPositionQueue } from '@/lib/driver/queue';
import { SAMPLE, shouldRecord, type Fix } from '@/lib/driver/sampler';
import { flushOnce, type SendOutcome } from '@/lib/driver/sender';
import { keepScreenOn } from '@/lib/driver/wake-lock';

export type GeoProblem = null | 'denied' | 'unavailable';
/** checking: đang xin khoá tab; held: tab này được phép chạy; other-tab: tab khác đang giữ. */
export type TabLock = 'checking' | 'held' | 'other-tab';

const GEO_OPTS: PositionOptions = { enableHighAccuracy: true, maximumAge: 0, timeout: 20_000 };
/** Máy chủ bỏ điểm có sai số > 100 m; bỏ luôn ở máy để fix kém không thành lastFix. */
const MAX_ACCURACY_M = 100;
const TICK_MS = 3_000;
const FETCH_TIMEOUT_MS = 15_000;
const LOCK_ATTEMPTS = 3;
const LOCK_RETRY_MS = 400;
const ZERO_ACCEPT_STREAK = 3;

const fetchWithTimeout: typeof fetch = (input, init) =>
  fetch(input, { ...init, signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) });

/** Giữ một Web Lock theo chuyến để chỉ một tab gửi vị trí. Không có navigator.locks thì coi như được giữ. */
function useTabLock(tripId: string): TabLock {
  const [lock, setLock] = useState<TabLock>('checking');
  useEffect(() => {
    const locks = typeof navigator !== 'undefined' ? navigator.locks : undefined;
    if (!locks) {
      setLock('held');
      return;
    }
    let cancelled = false;
    let release: (() => void) | null = null;
    let retryTimer: ReturnType<typeof setTimeout> | undefined;
    setLock('checking');

    const attempt = (n: number) => {
      void locks
        .request(`driver-${tripId}`, { ifAvailable: true }, (l) => {
          if (cancelled) return;
          if (!l) {
            // Lần mount trước (StrictMode / tải lại trang) có thể chưa kịp nhả khoá → thử lại vài lần.
            if (n + 1 < LOCK_ATTEMPTS) retryTimer = setTimeout(() => attempt(n + 1), LOCK_RETRY_MS);
            else setLock('other-tab');
            return;
          }
          setLock('held');
          return new Promise<void>((resolve) => (release = resolve));
        })
        .catch(() => {
          if (!cancelled) setLock('held');
        });
    };
    attempt(0);

    return () => {
      cancelled = true;
      clearTimeout(retryTimer);
      release?.();
    };
  }, [tripId]);
  return lock;
}

export function useDriverTracking(tripId: string, status: TripStatus) {
  const [queue] = useState(() => createPositionQueue(tripId, { get, set: (k, v) => set(k, v) }));
  const tabLock = useTabLock(tripId);

  const [gpsSpeedKmh, setGpsSpeedKmh] = useState<number | null>(null);
  const [pending, setPending] = useState(0);
  const [lastSentAt, setLastSentAt] = useState<number | null>(null);
  const [server, setServer] = useState<PositionsResponse | null>(null);
  const [geoProblem, setGeoProblem] = useState<GeoProblem>(null);
  const [wakeLockWarning, setWakeLockWarning] = useState(false);
  const [sessionExpired, setSessionExpired] = useState(false);
  const [storageError, setStorageError] = useState(false);
  const [serverIgnoring, setServerIgnoring] = useState(false);
  const [tripNotActive, setTripNotActive] = useState(false);

  const lastFixRef = useRef<Fix | null>(null);
  const zeroStreakRef = useRef(0);
  const flightRef = useRef<Promise<SendOutcome> | null>(null);

  const applyOutcome = useCallback((r: SendOutcome) => {
    if (r.kind !== 'unauthorized' && r.kind !== 'retry' && r.kind !== 'empty') setSessionExpired(false);
    switch (r.kind) {
      case 'sent':
        setServer(r.body);
        setLastSentAt(Date.now());
        if (r.count > 0 && r.body.accepted === 0) {
          zeroStreakRef.current += 1;
          if (zeroStreakRef.current >= ZERO_ACCEPT_STREAK) setServerIgnoring(true);
        } else if (r.body.accepted > 0) {
          zeroStreakRef.current = 0;
          setServerIgnoring(false);
        }
        break;
      case 'unauthorized':
        setSessionExpired(true);
        break;
      case 'stopped':
        setTripNotActive(true);
        break;
    }
  }, []);

  /** Một lần gửi dùng chung cho vòng 3 s và finish(): gọi chồng nhau nhận cùng một promise. */
  const flush = useCallback((): Promise<SendOutcome> => {
    if (flightRef.current) return flightRef.current;
    const run = (async () => {
      const r = await flushOnce(queue, tripId, fetchWithTimeout);
      applyOutcome(r);
      setPending(await queue.size());
      return r;
    })().finally(() => {
      flightRef.current = null;
    });
    flightRef.current = run;
    return run;
  }, [queue, tripId, applyOutcome]);

  /** Gửi đến khi hết hàng đợi, gặp retry/unauthorized/stopped hoặc quá hạn. Trả về số điểm còn lại. */
  const drain = useCallback(
    async (timeoutMs = 60_000): Promise<number> => {
      const deadline = Date.now() + timeoutMs;
      while (Date.now() < deadline && (await queue.size()) > 0) {
        const r = await flush();
        if (r.kind === 'retry' || r.kind === 'unauthorized' || r.kind === 'stopped') break;
      }
      const left = await queue.size();
      setPending(left);
      return left;
    },
    [queue, flush],
  );

  const clearQueue = useCallback(async () => {
    await queue.clear();
    setPending(0);
  }, [queue]);

  // Lấy GPS khi chuyến đang chạy và tab này giữ khoá
  useEffect(() => {
    if (status !== 'active' || tabLock !== 'held') return;
    if (!('geolocation' in navigator)) {
      setGeoProblem('unavailable');
      return;
    }
    const onPos = (pos: GeolocationPosition) => {
      setGeoProblem(null);
      const input = toPositionInput(pos.coords, pos.timestamp);
      setGpsSpeedKmh(input?.speedMps != null ? input.speedMps * 3.6 : null);
      if (!input) return;
      if (input.accuracyM !== null && input.accuracyM > MAX_ACCURACY_M) return;
      const fix: Fix = { lat: input.lat, lng: input.lng, recordedAtMs: pos.timestamp };
      if (!shouldRecord(lastFixRef.current, fix)) return;
      lastFixRef.current = fix;
      queue
        .push(input)
        .then((n) => {
          setPending(n);
          setStorageError(false);
        })
        .catch(() => setStorageError(true));
    };
    const onErr = (e: GeolocationPositionError) =>
      setGeoProblem(e.code === e.PERMISSION_DENIED ? 'denied' : 'unavailable');

    const watchId = navigator.geolocation.watchPosition(onPos, onErr, GEO_OPTS);
    const heartbeat = setInterval(
      () => navigator.geolocation.getCurrentPosition(onPos, onErr, GEO_OPTS),
      SAMPLE.heartbeatMs,
    );
    const release = keepScreenOn(() => setWakeLockWarning(true));
    return () => {
      navigator.geolocation.clearWatch(watchId);
      clearInterval(heartbeat);
      release();
    };
  }, [status, tabLock, queue]);

  // Gửi hàng đợi mỗi 3 giây (chỉ ở tab giữ khoá)
  useEffect(() => {
    if (tabLock !== 'held') return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const tick = async () => {
      if (stopped) return;
      try {
        if (navigator.onLine) await flush();
        if (stopped) return;
        setPending(await queue.size());
      } catch {
        // IndexedDB lỗi tạm thời — thử lại ở vòng sau.
      }
      if (stopped) return;
      timer = setTimeout(tick, TICK_MS);
    };
    void tick();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [tabLock, flush, queue]);

  return {
    tabLock,
    gpsSpeedKmh,
    pending,
    lastSentAt,
    server,
    geoProblem,
    wakeLockWarning,
    sessionExpired,
    storageError,
    serverIgnoring,
    tripNotActive,
    drain,
    clearQueue,
  };
}
