"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toPositionInput } from "@/lib/driver/position";
import { THRESHOLDS } from "@/lib/progress/types";
import { initialAlertState, stepAlert } from "@/lib/speed/alert-machine";
import { createLimitTracker } from "@/lib/speed/lookup";
import { createSpeedEstimator, type SpeedFix } from "@/lib/speed/speed-source";
import { alertText, createVoice, type Voice } from "@/lib/speed/voice";
import { createAnnouncer } from "@/lib/nav/announcer";
import { createGuide, routeBearing, type Guidance } from "@/lib/nav/guidance";
import { spokenText } from "@/lib/nav/instructions";
import type { SpeedLimit, SpeedRoute } from "@/lib/speed/zones";
import { cumulativeDistances } from "@/lib/speed/simulator";
import {
  limitSigns,
  pointOnRoute,
  upcomingLimit,
  upcomingLookaheadM,
  type RoutePos,
  type UpcomingLimit,
} from "@/lib/nav/route-progress";
import type { LatLng } from "@/lib/types";

const MUTED_KEY = "speed-alerts-muted";

export interface SpeedView {
  speedKmh: number | null;
  limit: SpeedLimit | null;
  offRoute: boolean;
  overspeed: boolean;
  /** Chỉ dẫn tới chỗ rẽ kế tiếp (null: chuyến cũ không có chỉ dẫn, lệch tuyến, hoặc đã qua bước cuối). */
  guidance: Guidance | null;
  /** Hướng của đoạn tuyến đang khớp (độ), dùng khi GPS chưa có hướng. */
  routeBearing: number | null;
  /** Vị trí đã khớp trên tuyến (null: chưa khớp hoặc lệch tuyến). */
  pos: RoutePos | null;
  /** Điểm chiếu của xe lên tuyến, để vẽ xe nằm đúng trên đường. */
  snapped: LatLng | null;
  /** Giới hạn tốc độ thay đổi ở phía trước. */
  upcoming: UpcomingLimit | null;
}

const EMPTY: SpeedView = {
  speedKmh: null,
  limit: null,
  offRoute: false,
  overspeed: false,
  guidance: null,
  routeBearing: null,
  pos: null,
  snapped: null,
  upcoming: null,
};

export function useSpeedAlerts(route: SpeedRoute | null) {
  const tracker = useMemo(
    () => (route ? createLimitTracker(route) : null),
    [route],
  );
  const estimatorRef = useRef<ReturnType<typeof createSpeedEstimator> | null>(
    null,
  );
  const alertRef = useRef(initialAlertState());
  const guide = useMemo(
    () =>
      route?.maneuvers?.length
        ? createGuide(route.geometry, route.maneuvers)
        : null,
    [route],
  );
  const announcerRef = useRef(createAnnouncer());
  const signs = useMemo(() => (route ? limitSigns(route) : []), [route]);
  const cum = useMemo(() => (route ? cumulativeDistances(route.geometry) : []), [route]);
  /** Biển đã báo trước bằng giọng nói (theo đoạn bắt đầu), mỗi biển một lần. */
  const warnedRef = useRef(new Set<number>());
  const voiceRef = useRef<Voice | null>(null);
  const mutedRef = useRef(false);
  const [muted, setMuted] = useState(false);
  const [audioReady, setAudioReady] = useState(false);
  const [view, setView] = useState<SpeedView>(EMPTY);

  const voice = useCallback(
    (): Voice => (voiceRef.current ??= createVoice()),
    [],
  );
  const estimator = useCallback(
    () => (estimatorRef.current ??= createSpeedEstimator()),
    [],
  );

  // Đổi tuyến → bắt đầu lại bộ ước lượng và trạng thái cảnh báo.
  useEffect(() => {
    estimatorRef.current = null;
    alertRef.current = initialAlertState();
    announcerRef.current = createAnnouncer();
    warnedRef.current = new Set();
    setView(EMPTY);
  }, [route]);

  const unlock = useCallback(() => {
    voice().unlock();
    setAudioReady(true);
  }, [voice]);

  useEffect(() => {
    let stored = false;
    try {
      stored = localStorage.getItem(MUTED_KEY) === "1";
    } catch {
      // localStorage bị chặn
    }
    mutedRef.current = stored;
    setMuted(stored);
  }, []);

  // Mở khoá âm thanh ở lần chạm đầu tiên — iOS bắt buộc. Dùng click chứ không phải pointerdown: nút "Bật âm thanh"
  // biến mất ngay sau khi mở khoá, nếu xảy ra ở pointerdown thì bố cục dịch và click rơi vào nút khác.
  useEffect(() => {
    const onTap = () => unlock();
    document.addEventListener("click", onTap, { once: true });
    return () => document.removeEventListener("click", onTap);
  }, [unlock]);

  const push = useCallback(
    (f: SpeedFix) => {
      const speedKmh = estimator().push(f);
      const reading = tracker
        ? tracker.update(f)
        : { offRoute: false, limit: null, segIndex: null, t: null };
      const guidance =
        guide && reading.segIndex !== null
          ? guide.at(reading.segIndex, reading.t ?? 0)
          : null;
      if (guidance) {
        const stage = announcerRef.current.update({
          next: guidance.next,
          distanceM: guidance.distanceM,
          speedKmh,
          offRoute: reading.offRoute,
        });
        if (stage && !mutedRef.current) {
          const stopName =
            guidance.next.stopSeq !== undefined
              ? route?.stopNames?.[guidance.next.stopSeq]
              : undefined;
          voice().speak(
            spokenText(
              guidance.next,
              stage === "now" ? null : guidance.distanceM,
              stopName,
            ),
            { priority: true },
          );
        }
      }
      const pos: RoutePos | null =
        reading.segIndex !== null ? { seg: reading.segIndex, t: reading.t ?? 0 } : null;
      const upcoming =
        pos && !reading.offRoute
          ? upcomingLimit(signs, cum, pos, reading.limit, upcomingLookaheadM(speedKmh))
          : null;
      // Báo trước khi giới hạn giảm (biển thật hoặc tham khảo), mỗi biển một lần.
      if (upcoming && (!reading.limit || upcoming.kmh < reading.limit.kmh)) {
        if (!warnedRef.current.has(upcoming.seg)) {
          warnedRef.current.add(upcoming.seg);
          if (!mutedRef.current) voice().speak(upcomingLimitText(upcoming));
        }
      }
      const { state, actions } = stepAlert(alertRef.current, {
        tMs: f.tMs,
        speedKmh,
        limit: reading.limit,
      });
      alertRef.current = state;
      if (!mutedRef.current)
        for (const a of actions) voice().speak(alertText(a));
      setView({
        speedKmh,
        limit: reading.limit,
        offRoute: reading.offRoute,
        overspeed: state.over,
        guidance,
        routeBearing:
          route && reading.segIndex !== null
            ? routeBearing(route.geometry, reading.segIndex)
            : null,
        pos,
        snapped: route && pos ? pointOnRoute(route.geometry, pos) : null,
        upcoming,
      });
    },
    [tracker, voice, estimator, guide, route, signs, cum],
  );

  const toggleMute = useCallback(() => {
    const next = !mutedRef.current;
    mutedRef.current = next;
    setMuted(next);
    try {
      localStorage.setItem(MUTED_KEY, next ? "1" : "0");
    } catch {
      // bỏ qua
    }
    if (!next) unlock();
  }, [unlock]);

  return { ...view, muted, audioReady, toggleMute, unlock, push };
}

const GEO_OPTS: PositionOptions = {
  enableHighAccuracy: true,
  maximumAge: 0,
  timeout: 20_000,
};

/** watchPosition riêng cho cảnh báo tốc độ (không đụng tới luồng gửi vị trí của GĐ1). */
export function useGpsSpeedFixes(
  enabled: boolean,
  onFix: (f: SpeedFix) => void,
) {
  const cb = useRef(onFix);
  useEffect(() => {
    cb.current = onFix;
  }, [onFix]);
  useEffect(() => {
    if (
      !enabled ||
      typeof navigator === "undefined" ||
      !("geolocation" in navigator)
    )
      return;
    const id = navigator.geolocation.watchPosition(
      (pos) => {
        const p = toPositionInput(pos.coords, pos.timestamp);
        if (!p) return;
        if (p.accuracyM !== null && p.accuracyM > THRESHOLDS.maxAccuracyM)
          return;
        cb.current({
          lat: p.lat,
          lng: p.lng,
          tMs: pos.timestamp,
          speedMps: p.speedMps,
        });
      },
      () => undefined, // lỗi quyền/GPS đã được DriverConsole hiển thị
      GEO_OPTS,
    );
    return () => navigator.geolocation.clearWatch(id);
  }, [enabled]);
}

/** "Còn 300 mét, vào đoạn giới hạn 50" — làm tròn 50 m cho dễ nghe. */
export function upcomingLimitText(u: UpcomingLimit): string {
  const m = Math.max(50, Math.round(u.distanceM / 50) * 50);
  return `Còn ${m} mét, vào đoạn giới hạn ${u.kmh}`;
}
