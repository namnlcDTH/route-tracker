"use client";

import type { SpeedLimit } from "@/lib/speed/zones";
import { Icon } from '@/components/ui/Icon';

export interface SpeedPanelProps {
  speedKmh: number | null;
  limit: SpeedLimit | null;
  offRoute: boolean;
  overspeed: boolean;
  muted: boolean;
  onToggleMute: () => void;
  audioReady: boolean;
  onEnableAudio: () => void;
  /** hud: dải gọn trên nền tối cho màn hình tài xế toàn bản đồ. */
  variant?: "default" | "hud";
}

export function SpeedPanel({
  speedKmh,
  limit,
  offRoute,
  overspeed,
  muted,
  onToggleMute,
  audioReady,
  onEnableAudio,
  variant = "default",
}: SpeedPanelProps) {
  if (variant === "hud") {
    return (
      <div className={`hud-speed ${overspeed ? "is-over" : ""}`}>
        <div className="hud-speed-read">
          <span className="hud-speed-num" data-testid="speed">
            {speedKmh === null ? "--" : Math.round(speedKmh)}
          </span>
          <span className="hud-speed-unit">km/h</span>
        </div>
        <div
          data-testid="speed-limit"
          data-estimated={limit ? String(limit.estimated) : undefined}
          data-overspeed={String(overspeed)}
          aria-label={
            limit
              ? `Giới hạn ${limit.kmh} km/h${limit.estimated ? " (tham khảo)" : ""}`
              : "Không có dữ liệu giới hạn"
          }
          className={`hud-sign ${limit ? "" : "is-empty"} ${limit?.estimated ? "is-est" : ""}`}
        >
          <span>{limit ? limit.kmh : "—"}</span>
          {limit?.estimated && <small>TK</small>}
        </div>
        {offRoute && <span className="hud-tag">Ngoài tuyến</span>}
        {!audioReady && !muted ? (
          <button type="button" onClick={onEnableAudio} className="hud-icon-btn is-attn">
            Bật âm thanh
          </button>
        ) : (
          <button
            type="button"
            onClick={onToggleMute}
            aria-label={muted ? "Bật tiếng cảnh báo" : "Tắt tiếng cảnh báo"}
            className="hud-icon-btn"
          >
            <Icon name={muted ? "volume-off" : "volume-on"} size={22} />
          </button>
        )}
      </div>
    );
  }
  const ring = limit
    ? limit.estimated
      ? "border-dashed border-red-600 text-black"
      : "border-red-600 text-black"
    : "border-gray-400 text-gray-500";
  return (
    <div className="space-y-2">
      <div
        className={`flex items-center justify-center gap-6 rounded p-3 ${overspeed ? "animate-pulse bg-red-600 text-white" : ""}`}
      >
        <div className="text-center">
          <div className="text-7xl font-bold tabular-nums" data-testid="speed">
            {speedKmh === null ? "--" : Math.round(speedKmh)}
          </div>
          <div>km/h</div>
        </div>
        <div className="flex flex-col items-center gap-2">
          <div
            data-testid="speed-limit"
            data-estimated={limit ? String(limit.estimated) : undefined}
            data-overspeed={String(overspeed)}
            aria-label={
              limit
                ? `Giới hạn ${limit.kmh} km/h${limit.estimated ? " (tham khảo)" : ""}`
                : "Không có dữ liệu giới hạn"
            }
            className={`flex h-24 w-24 flex-col items-center justify-center rounded-full border-8 bg-white ${ring}`}
          >
            <span className="text-3xl font-bold tabular-nums">
              {limit ? limit.kmh : "—"}
            </span>
            {limit?.estimated && (
              <span className="text-xs font-semibold">TK</span>
            )}
          </div>
          {offRoute && <span className="text-sm">Ngoài tuyến</span>}
          <button
            type="button"
            onClick={onToggleMute}
            aria-label={muted ? "Bật tiếng cảnh báo" : "Tắt tiếng cảnh báo"}
            className="btn-secondary px-3 py-1 text-sm"
          >
            <Icon name={muted ? "volume-off" : "volume-on"} size={16} />
            {muted ? "Đã tắt tiếng" : "Có tiếng"}
          </button>
        </div>
      </div>
      {!audioReady && !muted && (
        <button
          type="button"
          onClick={onEnableAudio}
          className="btn-primary w-full"
        >
          Bật âm thanh cảnh báo
        </button>
      )}
    </div>
  );
}
