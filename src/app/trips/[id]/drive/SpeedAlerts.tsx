'use client';

import { SpeedPanel } from '@/components/SpeedPanel';
import type { SpeedRoute } from '@/lib/speed/zones';
import { useGpsSpeedFixes, useSpeedAlerts } from './useSpeedAlerts';

/** Tốc độ + biển giới hạn dùng GPS thật. fallbackSpeedKmh: tốc độ máy chủ báo khi GPS chưa có. */
export function SpeedAlerts({
  route,
  active,
  fallbackSpeedKmh,
  variant,
}: {
  route: SpeedRoute;
  active: boolean;
  fallbackSpeedKmh: number | null;
  variant?: 'default' | 'hud';
}) {
  const a = useSpeedAlerts(route);
  useGpsSpeedFixes(active, a.push);
  return (
    <SpeedPanel
      speedKmh={a.speedKmh ?? fallbackSpeedKmh}
      limit={a.limit}
      offRoute={a.offRoute}
      overspeed={a.overspeed}
      muted={a.muted}
      onToggleMute={a.toggleMute}
      audioReady={a.audioReady}
      onEnableAudio={a.unlock}
      variant={variant}
    />
  );
}
