'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { SpeedPanel } from '@/components/SpeedPanel';
import { cumulativeDistances, pointAtDistance } from '@/lib/speed/simulator';
import type { SpeedRoute } from '@/lib/speed/zones';
import { useSpeedAlerts } from './useSpeedAlerts';

const TICK_MS = 500;
const RATES = [1, 5, 20] as const;

export function SimConsole({ tripId, title, route }: { tripId: string; title: string; route: SpeedRoute }) {
  const cum = useMemo(() => cumulativeDistances(route.geometry), [route]);
  const totalM = cum[cum.length - 1] ?? 0;
  const a = useSpeedAlerts(route);
  const { push, unlock } = a;

  const [running, setRunning] = useState(false);
  const [speedKmh, setSpeedKmh] = useState(60);
  const [rate, setRate] = useState<number>(1);
  const [distM, setDistM] = useState(0);
  const [jumpKm, setJumpKm] = useState('');
  const sim = useRef({ speedKmh: 60, rate: 1, distM: 0, tMs: 0 });

  const emit = () => {
    const s = sim.current;
    const p = pointAtDistance(route.geometry, cum, s.distM);
    push({ lat: p.lat, lng: p.lng, tMs: s.tMs, speedMps: s.speedKmh / 3.6 });
    setDistM(s.distM);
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
    setRunning((r) => !r);
  };

  const jump = () => {
    const km = Number(jumpKm.replace(',', '.'));
    if (!Number.isFinite(km)) return;
    sim.current.distM = Math.max(0, Math.min(totalM, km * 1000));
    emit();
  };

  return (
    <main className="mx-auto max-w-md space-y-4 p-4">
      <p className="rounded bg-amber-400 p-2 text-center font-bold text-black">MÔ PHỎNG — không gửi vị trí</p>
      <h1 className="text-lg font-semibold">{title}</h1>

      <SpeedPanel
        speedKmh={a.speedKmh}
        limit={a.limit}
        offRoute={a.offRoute}
        overspeed={a.overspeed}
        muted={a.muted}
        onToggleMute={a.toggleMute}
        audioReady={a.audioReady}
        onEnableAudio={a.unlock}
      />

      <p className="text-center tabular-nums">
        km {(distM / 1000).toFixed(2)} / {(totalM / 1000).toFixed(2)}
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
          className="w-full"
        />
      </label>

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
          className="rounded border p-1"
        >
          {RATES.map((r) => (
            <option key={r} value={r}>
              x{r}
            </option>
          ))}
        </select>
      </label>

      <div className="flex items-center gap-2">
        <input
          inputMode="decimal"
          aria-label="Nhảy tới km"
          placeholder="km"
          value={jumpKm}
          onChange={(e) => setJumpKm(e.target.value)}
          className="w-24 rounded border p-1"
        />
        <button type="button" onClick={jump} className="btn-secondary">
          Nhảy
        </button>
      </div>

      <a href={`/trips/${tripId}/drive`} className="block text-center underline">
        Về trang tài xế thật
      </a>
    </main>
  );
}
