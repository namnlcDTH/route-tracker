'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { NavHud } from '@/components/NavHud';
import type { MapCamera } from '@/components/TripMap';
import { TripMapLazy } from '@/components/TripMapLazy';
import { cumulativeDistances, pointAtDistance } from '@/lib/speed/simulator';
import type { SpeedRoute } from '@/lib/speed/zones';
import type { LatLng } from '@/lib/types';
import { limitSigns } from '@/lib/nav/route-progress';
import { kmNum } from '@/lib/viewer/format';
import { useSpeedAlerts } from './useSpeedAlerts';

const TICK_MS = 500;
const RATES = [1, 5, 20] as const;
const DARK_STYLE = 'https://tiles.openfreemap.org/styles/dark';
const NAV_BLUE = '#3d7bff';
const NO_STOPS: never[] = [];

/** Chạy thử dẫn đường + cảnh báo tốc độ trên tuyến thật mà không gửi vị trí, không đổi trạng thái chuyến. */
export function SimConsole({
  backHref,
  title,
  route,
  autoStart = false,
  realDriverHref,
  initialRate = 1,
  initialKmh = 60,
}: {
  backHref: string;
  title: string;
  route: SpeedRoute;
  /** Chạy ngay khi mở trang (trang demo). */
  autoStart?: boolean;
  /** Link về trang tài xế thật; bỏ trống ở trang demo. */
  realDriverHref?: string;
  initialRate?: number;
  initialKmh?: number;
}) {
  const cum = useMemo(() => cumulativeDistances(route.geometry), [route]);
  const totalM = cum[cum.length - 1] ?? 0;
  const a = useSpeedAlerts(route);
  const { push, unlock } = a;

  const [running, setRunning] = useState(autoStart);
  const [speedKmh, setSpeedKmh] = useState(initialKmh);
  const [rate, setRate] = useState<number>(initialRate);
  const [distM, setDistM] = useState(0);
  const [pos, setPos] = useState<LatLng>(() => pointAtDistance(route.geometry, cum, 0));
  const [jumpKm, setJumpKm] = useState('');
  const [sheetOpen, setSheetOpen] = useState(!autoStart);
  const [camera, setCamera] = useState<MapCamera>({ mode: 'nav', nonce: 0 });
  const [viewH, setViewH] = useState(800);
  const [nowMs, setNowMs] = useState(0);
  const sim = useRef({ speedKmh: initialKmh, rate: initialRate, distM: 0, tMs: 0 });

  useEffect(() => {
    const onResize = () => setViewH(window.innerHeight);
    onResize();
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const emit = () => {
    const s = sim.current;
    const p = pointAtDistance(route.geometry, cum, s.distM);
    push({ lat: p.lat, lng: p.lng, tMs: s.tMs, speedMps: s.speedKmh / 3.6 });
    setDistM(s.distM);
    setPos(p);
    setNowMs(Date.now());
  };

  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => {
      const s = sim.current;
      const dt = TICK_MS * s.rate;
      s.tMs += dt;
      s.distM = Math.min(totalM, s.distM + (s.speedKmh / 3.6) * (dt / 1000));
      const p = pointAtDistance(route.geometry, cum, s.distM);
      push({ lat: p.lat, lng: p.lng, tMs: s.tMs, speedMps: s.speedKmh / 3.6 });
      setDistM(s.distM);
      setPos(p);
      setNowMs(Date.now());
      if (s.distM >= totalM) setRunning(false);
    }, TICK_MS);
    return () => clearInterval(id);
  }, [running, totalM, cum, route, push]);

  const toggle = () => {
    unlock();
    if (!running && sim.current.distM >= totalM) {
      sim.current.distM = 0;
      emit();
    }
    if (!running) setCamera((c) => ({ mode: 'nav', nonce: c.nonce + 1 }));
    setRunning((r) => !r);
  };

  const jump = () => {
    const km = Number(jumpKm.replace(',', '.'));
    if (!Number.isFinite(km)) return;
    sim.current.distM = Math.max(0, Math.min(totalM, km * 1000));
    emit();
  };

  const car = useMemo(() => ({ lat: pos.lat, lng: pos.lng, heading: a.routeBearing }), [pos, a.routeBearing]);
  const signs = useMemo(() => limitSigns(route), [route]);
  const navPad = useMemo(() => ({ top: Math.round(viewH * 0.42), bottom: 110, left: 20, right: 20 }), [viewH]);
  const remainingM = Math.max(0, totalM - distM);
  const remainingS = speedKmh > 0 ? remainingM / (speedKmh / 3.6) : null;
  const etaAt = remainingS !== null && nowMs > 0 ? new Date(nowMs + remainingS * 1000).toISOString() : null;

  return (
    <main className="drv is-nav sim-nav">
      <TripMapLazy
        geometry={route.geometry}
        progress={a.pos}
        limitSigns={signs}
        stops={NO_STOPS}
        car={car}
        styleUrl={DARK_STYLE}
        routeColor={NAV_BLUE}
        camera={camera}
        padding={navPad}
        onUserMove={() => setCamera((c) => (c.mode === 'free' ? c : { mode: 'free', nonce: c.nonce }))}
        navControl={false}
        navBearing={a.routeBearing}
        navSpeedKmh={speedKmh}
        buildings3d
        routeWidth={10}
        className="drv-map"
      />

      <NavHud
        backHref={backHref}
        guidance={a.guidance}
        stopNames={route.stopNames}
        fallbackStop={null}
        bannerMessage={
          distM >= totalM && totalM > 0 ? 'Đã tới cuối tuyến mô phỏng' : 'Bấm “Bắt đầu mô phỏng” trong bảng dưới'
        }
        offRoute={a.offRoute}
        speedKmh={a.speedKmh}
        limit={a.limit}
        overspeed={a.overspeed}
        upcoming={a.upcoming}
        etaAt={etaAt}
        remainingS={remainingS}
        remainingM={remainingM}
        muted={a.muted}
        audioReady={a.audioReady}
        onToggleMute={a.toggleMute}
        onEnableAudio={a.unlock}
        following={camera.mode === 'nav'}
        onFollow={() => setCamera((c) => ({ mode: 'nav', nonce: c.nonce + 1 }))}
        onOverview={() => setCamera((c) => ({ mode: 'overview', nonce: c.nonce + 1 }))}
        sheetOpen={sheetOpen}
        onToggleSheet={() => setSheetOpen((o) => !o)}
      />

      <section id="drv-sheet" className="drv-sheet is-nav sim" hidden={!sheetOpen}>
        <p className="sim-banner">MÔ PHỎNG — không gửi vị trí</p>
        <h1 className="display text-2xl">{title}</h1>

        <p className="num text-center text-2xl">
          {kmNum(distM, 2)} <span className="muted">/ {kmNum(totalM, 2)} km</span>
        </p>

        <button type="button" onClick={toggle} className="btn-primary w-full">
          {running ? 'Tạm dừng' : 'Bắt đầu mô phỏng'}
        </button>

        <label className="block">
          <span>Tốc độ: {speedKmh} km/h</span>
          <input
            type="range"
            min={0}
            max={140}
            step={5}
            value={speedKmh}
            aria-label="Tốc độ mô phỏng"
            onChange={(e) => {
              const v = Number(e.target.value);
              sim.current.speedKmh = v;
              setSpeedKmh(v);
            }}
            className="w-full accent-[#ffb627]"
          />
        </label>

        <div className="flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-2">
            <span>Tua</span>
            <select
              aria-label="Tua"
              value={rate}
              onChange={(e) => {
                const v = Number(e.target.value);
                sim.current.rate = v;
                setRate(v);
              }}
              className="input min-h-0 py-1"
            >
              {RATES.map((r) => (
                <option key={r} value={r}>
                  x{r}
                </option>
              ))}
            </select>
          </label>
          <input
            inputMode="decimal"
            aria-label="Nhảy tới km"
            placeholder="km"
            value={jumpKm}
            onChange={(e) => setJumpKm(e.target.value)}
            className="input num w-24"
          />
          <button type="button" onClick={jump} className="btn-secondary">
            Nhảy
          </button>
        </div>

        {realDriverHref && (
          <a href={realDriverHref} className="textlink text-center">
            Về trang tài xế thật
          </a>
        )}
      </section>
    </main>
  );
}
