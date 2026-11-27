'use client';

import Link from 'next/link';
import { distanceText, maneuverIcon, maneuverText } from '@/lib/nav/instructions';
import type { Guidance } from '@/lib/nav/guidance';
import type { UpcomingLimit } from '@/lib/nav/route-progress';
import type { SpeedLimit } from '@/lib/speed/zones';
import { durationText, hhmm } from '@/lib/viewer/format';
import { laneIcon, NavArrow } from './NavArrow';

export interface NavFallbackStop {
  seq: number;
  name: string;
  remainingM: number;
}

export interface NavHudProps {
  backHref?: string;
  guidance: Guidance | null;
  stopNames?: string[];
  /** Không có chỉ dẫn (chuyến cũ): hiện điểm dừng kế tiếp. */
  fallbackStop: NavFallbackStop | null;
  /** Thông điệp thay cho thẻ khi không có gì để chỉ (đã đến nơi, đang chờ GPS…). */
  bannerMessage?: string | null;
  offRoute: boolean;
  speedKmh: number | null;
  limit: SpeedLimit | null;
  overspeed: boolean;
  /** Giới hạn tốc độ đổi ở phía trước (báo trước để giảm tốc kịp). */
  upcoming?: UpcomingLimit | null;
  etaAt: string | null;
  remainingS: number | null;
  remainingM: number | null;
  muted: boolean;
  audioReady: boolean;
  onToggleMute: () => void;
  onEnableAudio: () => void;
  following: boolean;
  onFollow: () => void;
  onOverview: () => void;
  sheetOpen: boolean;
  onToggleSheet: () => void;
  sendOk?: boolean;
  sendText?: string;
}

function Banner({
  guidance,
  stopNames,
  fallbackStop,
  bannerMessage,
  offRoute,
}: Pick<NavHudProps, 'guidance' | 'stopNames' | 'fallbackStop' | 'bannerMessage' | 'offRoute'>) {
  if (offRoute) {
    return (
      <section className="nav-banner is-off" aria-live="polite">
        <div className="nav-banner-main">
          <NavArrow icon="uturn" />
          <div>
            <p className="nav-banner-dist">Lệch tuyến</p>
            <p className="nav-banner-road">Quay lại lộ trình</p>
          </div>
        </div>
      </section>
    );
  }
  if (guidance) {
    const { next, after, distanceM } = guidance;
    const stopName = next.stopSeq !== undefined ? stopNames?.[next.stopSeq] : undefined;
    const isArrive = next.type === 'arrive_stop' || next.type === 'arrive_final';
    const road = isArrive ? maneuverText(next, stopName) : next.name || maneuverText(next);
    const [num, unit] = distanceText(distanceM).split(' ');
    return (
      <section className="nav-banner" aria-live="polite" data-testid="nav-banner">
        <div className="nav-banner-main">
          <NavArrow icon={maneuverIcon(next)} />
          <div className="nav-banner-text">
            <p className="nav-banner-dist">
              {num}
              <small> {unit}</small>
            </p>
            <p className="nav-banner-road" title={maneuverText(next, stopName)}>
              {road}
            </p>
            {!isArrive && next.name && <p className="nav-banner-act">{maneuverText({ ...next, name: '' })}</p>}
          </div>
        </div>
        {next.lanes && next.lanes.length > 1 && (
          <div className="nav-lanes" aria-label="Làn đường">
            {next.lanes.map((l, i) => (
              <NavArrow key={i} icon={laneIcon(l.indications[0] ?? 'straight')} size={26} dim={!l.valid} />
            ))}
          </div>
        )}
        {after && (
          <p className="nav-banner-after">
            Sau đó <NavArrow icon={maneuverIcon(after)} size={18} />{' '}
            {maneuverText(after, after.stopSeq !== undefined ? stopNames?.[after.stopSeq] : undefined)}
          </p>
        )}
      </section>
    );
  }
  if (fallbackStop) {
    const [num, unit] = distanceText(fallbackStop.remainingM).split(' ');
    return (
      <section className="nav-banner" aria-live="polite">
        <div className="nav-banner-main">
          <span className="nav-banner-badge">{fallbackStop.seq + 1}</span>
          <div className="nav-banner-text">
            <p className="nav-banner-dist">
              {num}
              <small> {unit}</small>
            </p>
            <p className="nav-banner-road">{fallbackStop.name}</p>
            <p className="nav-banner-act">Điểm tiếp theo</p>
          </div>
        </div>
      </section>
    );
  }
  return (
    <section className="nav-banner is-quiet" aria-live="polite">
      <p className="nav-banner-road">{bannerMessage ?? 'Đang chờ vị trí đầu tiên…'}</p>
    </section>
  );
}

export function NavHud(p: NavHudProps) {
  const currentName = p.guidance?.currentName ?? '';
  return (
    <div className="nav">
      <nav className="nav-rail" aria-label="Điều khiển dẫn đường">
        {p.backHref && (
          <Link href={p.backHref} className="nav-rail-btn" aria-label="Về trang chuyến">
            <svg viewBox="0 0 24 24" aria-hidden>
              <path d="M15 5l-7 7 7 7" />
            </svg>
          </Link>
        )}
        <button
          type="button"
          className="nav-rail-btn"
          onClick={p.onFollow}
          aria-pressed={p.following}
          aria-label="Bám theo xe"
        >
          <svg viewBox="0 0 24 24" aria-hidden>
            <path d="M12 3l7 18-7-4-7 4z" />
          </svg>
        </button>
        <button
          type="button"
          className="nav-rail-btn"
          onClick={p.audioReady || p.muted ? p.onToggleMute : p.onEnableAudio}
          aria-label={p.muted ? 'Bật giọng nói' : 'Tắt giọng nói'}
          aria-pressed={!p.muted}
        >
          <svg viewBox="0 0 24 24" aria-hidden>
            <path d="M4 9v6h4l5 4V5L8 9z" />
            {p.muted ? <path d="M17 9l5 6M22 9l-5 6" /> : <path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12" />}
          </svg>
        </button>
        <button type="button" className="nav-rail-btn" onClick={p.onOverview} aria-label="Xem toàn tuyến">
          <svg viewBox="0 0 24 24" aria-hidden>
            <path d="M4 8V4h4M20 8V4h-4M4 16v4h4M20 16v4h-4" />
            <path d="M7.5 15.5c2-5 3.5 1 5.5-3s3-2 3.5-3" />
          </svg>
        </button>
      </nav>

      <div className="nav-top">
        <Banner
          guidance={p.guidance}
          stopNames={p.stopNames}
          fallbackStop={p.fallbackStop}
          bannerMessage={p.bannerMessage}
          offRoute={p.offRoute}
        />
        <div className={`nav-speed ${p.overspeed ? 'is-over' : ''}`}>
          <div
            data-testid="speed-limit"
            data-estimated={p.limit ? String(p.limit.estimated) : undefined}
            data-overspeed={String(p.overspeed)}
            aria-label={
              p.limit
                ? `Giới hạn ${p.limit.kmh} km/h${p.limit.estimated ? ' (tham khảo)' : ''}`
                : 'Không có dữ liệu giới hạn'
            }
            className={`nav-sign ${p.limit ? '' : 'is-empty'} ${p.limit?.estimated ? 'is-est' : ''}`}
          >
            <span>{p.limit ? p.limit.kmh : '—'}</span>
            {p.limit?.estimated && <small>TK</small>}
          </div>
          <div className="nav-speed-now">
            <span data-testid="speed">{p.speedKmh === null ? '--' : Math.round(p.speedKmh)}</span>
            <small>km/h</small>
          </div>
        </div>
        {p.upcoming && (
          <div
            className={`nav-upcoming ${p.limit && p.upcoming.kmh < p.limit.kmh ? 'is-lower' : ''}`}
            data-testid="upcoming-limit"
            role="status"
          >
            <span className={`nav-sign is-mini ${p.upcoming.estimated ? 'is-est' : ''}`} aria-hidden>
              <span>{p.upcoming.kmh}</span>
            </span>
            <span>
              Còn {distanceText(p.upcoming.distanceM)}
              <small>vào đoạn {p.upcoming.kmh} km/h{p.upcoming.estimated ? ' (tham khảo)' : ''}</small>
            </span>
          </div>
        )}
        {!p.audioReady && !p.muted && (
          <button type="button" className="nav-audio" onClick={p.onEnableAudio}>
            Chạm để bật giọng nói
          </button>
        )}
      </div>

      {currentName && <p className="nav-street">{currentName}</p>}

      <div className="nav-bottom">
        <div className="nav-eta">
          <p className="nav-eta-time">{p.etaAt ? hhmm(p.etaAt) : '--:--'}</p>
          <p className="nav-eta-rest">
            {p.remainingS !== null ? durationText(p.remainingS) : '—'}
            {' · '}
            {p.remainingM !== null ? distanceText(p.remainingM) : '—'}
            {p.sendText && (
              <span data-testid="send-status" className="nav-send">
                <span className={`drv-dot ${p.sendOk ? 'is-ok' : 'is-wait'}`} aria-hidden />
                {p.sendText}
              </span>
            )}
          </p>
        </div>
        <button
          type="button"
          className="nav-more"
          aria-expanded={p.sheetOpen}
          aria-controls="drv-sheet"
          aria-label={p.sheetOpen ? 'Đóng chi tiết chuyến' : 'Chi tiết chuyến'}
          onClick={p.onToggleSheet}
        >
          <svg viewBox="0 0 24 24" aria-hidden>
            <path d={p.sheetOpen ? 'M6 9l6 6 6-6' : 'M6 15l6-6 6 6'} />
          </svg>
        </button>
      </div>
    </div>
  );
}
