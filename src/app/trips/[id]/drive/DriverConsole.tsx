'use client';

import Link from 'next/link';
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import type { TripStatus } from '@/lib/db/mappers';
import type { LngLat } from '@/lib/types';
import { hhmm, kmNum, kmText } from '@/lib/viewer/format';
import type { SpeedRoute } from '@/lib/speed/zones';
import { RouteRibbon } from '@/components/RouteRibbon';
import { NavHud } from '@/components/NavHud';
import { limitSigns } from '@/lib/nav/route-progress';
import { TripMapLazy } from '@/components/TripMapLazy';
import type { MapCamera } from '@/components/TripMap';
import { useDriverTracking } from './useDriverTracking';
import { Icon } from '@/components/ui/Icon';
import { useGpsSpeedFixes, useSpeedAlerts } from './useSpeedAlerts';

const CONFIRM_RESET_MS = 5_000;
const DARK_STYLE = 'https://tiles.openfreemap.org/styles/dark';
const ROUTE_AMBER = '#ffb627';
const NAV_BLUE = '#3d7bff';
/** Dưới tốc độ này hướng GPS không đáng tin: xoay bản đồ theo hướng đoạn tuyến. */
const HEADING_MIN_KMH = 5;

export interface DriverStop {
  seq: number;
  name: string;
  lat: number;
  lng: number;
  dwellMin: number;
  /** Quãng đường từ đầu tuyến tới điểm này (m). */
  atM: number;
}

function GeoHelp() {
  return (
    <div className="drv-alert is-bad">
      <p className="font-semibold">Trình duyệt đang chặn quyền vị trí.</p>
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

/** Bước kết thúc: idle → confirm (bấm lần 2) → leftover (còn điểm chưa gửi, cần bấm thêm). */
type FinishStep = { kind: 'idle' } | { kind: 'confirm' } | { kind: 'leftover'; count: number };

export function DriverConsole({
  tripId,
  title,
  initialStatus,
  speedRoute,
  geometry,
  stops,
  totalDistanceM,
}: {
  tripId: string;
  title: string;
  initialStatus: TripStatus;
  speedRoute: SpeedRoute | null;
  geometry: LngLat[];
  stops: DriverStop[];
  totalDistanceM: number;
}) {
  const [status, setStatus] = useState<TripStatus>(initialStatus);
  const [finishStep, setFinishStep] = useState<FinishStep>({ kind: 'idle' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [camera, setCamera] = useState<MapCamera>({ mode: initialStatus === 'active' ? 'nav' : 'overview', nonce: 0 });
  const [sheetOpen, setSheetOpen] = useState(false);
  const [viewH, setViewH] = useState(800);
  const [listOpen, setListOpen] = useState(initialStatus !== 'active');
  const [pad, setPad] = useState({ top: 120, bottom: 280, left: 28, right: 76 });
  const headRef = useRef<HTMLDivElement>(null);
  const sheetRef = useRef<HTMLElement>(null);
  const confirmTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const mountedRef = useRef(false);
  const t = useDriverTracking(tripId, status);
  const otherTab = t.tabLock === 'other-tab';
  const active = status === 'active';
  // Chế độ dẫn đường: chuyến đang chạy trên tab không bị tab khác giữ khoá gửi vị trí.
  const navMode = active && !otherTab;
  const a = useSpeedAlerts(speedRoute);
  useGpsSpeedFixes(navMode && t.tabLock === 'held' && speedRoute !== null, a.push);

  useEffect(() => {
    const onResize = () => setViewH(window.innerHeight);
    onResize();
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      clearTimeout(confirmTimer.current);
    };
  }, []);

  // Căn tuyến vào phần bản đồ không bị đầu trang và bảng che. Điện thoại: bảng nằm dưới;
  // màn hình rộng: bảng nổi bên trái (xem CSS @media) nên chừa lề trái thay vì lề dưới.
  useLayoutEffect(() => {
    const head = headRef.current;
    const sheet = sheetRef.current;
    if (!head || !sheet) return;
    const measure = () =>
      setPad((p) => {
        const s = sheet.getBoundingClientRect();
        const floating = s.left > 0;
        const next = {
          top: Math.round(head.getBoundingClientRect().bottom) + 12,
          bottom: floating ? 32 : Math.round(window.innerHeight - s.top) + 12,
          left: floating ? Math.round(s.right) + 24 : 28,
          right: 76,
        };
        return p.top === next.top && p.bottom === next.bottom && p.left === next.left ? p : next;
      });
    measure();
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
    ro?.observe(head);
    ro?.observe(sheet);
    window.addEventListener('resize', measure);
    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [navMode]);

  const showOverview = () => setCamera((c) => ({ mode: 'overview', nonce: c.nonce + 1 }));
  const followCar = () => setCamera((c) => ({ mode: navMode ? 'nav' : 'follow', nonce: c.nonce + 1 }));
  // Người dùng tự kéo/zoom → thả tự do, không giật bản đồ về nữa.
  const onUserMove = () => setCamera((c) => (c.mode === 'free' ? c : { mode: 'free', nonce: c.nonce }));

  const start = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/trips/${tripId}/start`, { method: 'POST' });
      if (res.ok) {
        setStatus('active');
        setListOpen(false);
        setCamera((c) => ({ mode: 'nav', nonce: c.nonce + 1 }));
      } else {
        setError((await res.json().catch(() => ({}))).message ?? 'Không bắt đầu được chuyến.');
      }
    } catch {
      setError('Không bắt đầu được chuyến. Kiểm tra kết nối mạng.');
    } finally {
      setBusy(false);
    }
  };

  const doFinish = async () => {
    if (!mountedRef.current) return;
    const res = await fetch(`/api/trips/${tripId}/finish`, { method: 'POST' });
    if (res.ok) {
      await t.clearQueue().catch(() => undefined);
      setStatus('finished');
      setListOpen(true);
      setSheetOpen(false);
      showOverview();
    } else {
      setError((await res.json().catch(() => ({}))).message ?? 'Không kết thúc được chuyến.');
    }
  };

  const finish = async () => {
    clearTimeout(confirmTimer.current);
    if (finishStep.kind === 'idle') {
      setFinishStep({ kind: 'confirm' });
      confirmTimer.current = setTimeout(() => setFinishStep({ kind: 'idle' }), CONFIRM_RESET_MS);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      if (finishStep.kind === 'confirm') {
        const unmounted = () => !mountedRef.current;
        const left = await t.drain(60_000, unmounted);
        // Rời trang trong lúc đang gửi nốt → không tự kết thúc chuyến.
        if (unmounted()) return;
        if (left > 0) {
          setFinishStep({ kind: 'leftover', count: left });
          return;
        }
      }
      await doFinish();
      setFinishStep({ kind: 'idle' });
    } catch {
      setError('Không kết thúc được chuyến. Kiểm tra kết nối mạng.');
    } finally {
      setBusy(false);
    }
  };

  const progress = t.server?.progress;
  const nextStop = t.server?.nextStop;
  const finished = status === 'finished';
  const nextSeq = active ? (progress?.nextStopSeq ?? null) : finished ? stops.length : null;
  const doneM = finished ? totalDistanceM : (progress?.distanceDoneM ?? 0);
  const speedKmh = a.speedKmh ?? t.gpsSpeedKmh ?? progress?.speedKmh ?? null;

  const gps = t.gpsPos;
  // Hướng xe: GPS khi đang chạy đủ nhanh, còn lại theo hướng đoạn tuyến đang khớp.
  const gpsHeading = gps?.heading ?? null;
  // Xe đang bám tuyến: vẽ ở điểm chiếu lên đường và quay theo hướng đường (không nhảy lệch theo sai số GPS).
  const snapped = a.offRoute ? null : a.snapped;
  const bearing = snapped
    ? (a.routeBearing ?? gpsHeading)
    : gpsHeading !== null && (speedKmh ?? 0) >= HEADING_MIN_KMH
      ? gpsHeading
      : (a.routeBearing ?? gpsHeading);
  const car = useMemo(() => {
    if (snapped) return { lat: snapped.lat, lng: snapped.lng, heading: bearing };
    if (gps) return { lat: gps.lat, lng: gps.lng, heading: bearing };
    if (progress && progress.lat !== null && progress.lng !== null)
      return { lat: progress.lat, lng: progress.lng, heading: progress.heading ?? bearing };
    return null;
  }, [snapped, gps, progress, bearing]);
  const signs = useMemo(() => (speedRoute ? limitSigns(speedRoute) : undefined), [speedRoute]);
  // Dẫn đường: xe nằm khoảng 2/3 màn hình để nhìn được phía trước.
  const navPad = useMemo(() => ({ top: Math.round(viewH * 0.42), bottom: 110, left: 20, right: 20 }), [viewH]);
  const remainingM = Math.max(0, totalDistanceM - doneM);
  const etaAt = progress?.etaFinalAt ?? null;
  const remainingS = etaAt ? Math.max(0, (Date.parse(etaAt) - Date.now()) / 1000) : null;
  const sendText =
    t.pending === 0
      ? `Đã gửi${t.lastSentAt ? ` lúc ${new Date(t.lastSentAt).toLocaleTimeString('vi-VN')}` : ''}`
      : `Đang chờ gửi ${t.pending} điểm`;
  const totalDwellMin = stops.reduce((n, s) => n + s.dwellMin, 0);
  const mapStops = useMemo(() => stops.map(({ seq, name, lat, lng }) => ({ seq, name, lat, lng })), [stops]);

  const finishLabel =
    finishStep.kind === 'leftover'
      ? 'Kết thúc dù còn điểm chưa gửi'
      : finishStep.kind === 'confirm'
        ? 'Bấm lần nữa để kết thúc'
        : 'Kết thúc chuyến';
  const statusChip = status === 'planned' ? 'Chưa khởi hành' : active ? 'Đang chạy' : 'Đã kết thúc';

  return (
    <main
      className={`drv ${navMode ? 'is-nav' : ''}`}
      style={{ '--drv-sheet-h': `${navMode ? 0 : pad.bottom}px` } as CSSProperties}
    >
      <TripMapLazy
        // Đang chạy: vẽ bằng tuyến đầy đủ (cùng toạ độ với bộ khớp vị trí) để cắt đúng phần đã đi.
        geometry={active && speedRoute ? speedRoute.geometry : geometry}
        progress={active && speedRoute && !a.offRoute ? a.pos : null}
        limitSigns={active ? signs : undefined}
        stops={mapStops}
        car={active ? car : null}
        styleUrl={DARK_STYLE}
        routeColor={navMode ? NAV_BLUE : ROUTE_AMBER}
        nextStopSeq={nextSeq}
        camera={camera}
        padding={navMode && camera.mode === 'nav' ? navPad : pad}
        onUserMove={onUserMove}
        navControl={false}
        navBearing={bearing}
        navSpeedKmh={speedKmh}
        buildings3d
        routeWidth={navMode ? 10 : 5}
        className="drv-map"
      />

      {navMode && (
        <NavHud
          backHref={`/trips/${tripId}`}
          guidance={a.guidance}
          stopNames={speedRoute?.stopNames}
          fallbackStop={nextStop ? { seq: nextStop.seq, name: nextStop.name, remainingM: nextStop.remainingM } : null}
          bannerMessage={
            t.server?.atFinalStop
              ? 'Bạn đã đến nơi — mở chi tiết để kết thúc chuyến'
              : t.server && !nextStop
                ? 'Đã qua điểm cuối — mở chi tiết để kết thúc chuyến'
                : null
          }
          offRoute={a.offRoute || Boolean(progress?.offRoute && !a.guidance)}
          speedKmh={speedKmh}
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
          onFollow={followCar}
          onOverview={showOverview}
          sheetOpen={sheetOpen}
          onToggleSheet={() => setSheetOpen((o) => !o)}
          sendOk={t.pending === 0}
          sendText={sendText}
        />
      )}

      <div ref={headRef} className="drv-head" hidden={navMode}>
        <div className="drv-titlebar">
          <Link href={`/trips/${tripId}`} className="drv-back" aria-label="Về trang chuyến">
            <Icon name="arrow-left" size={20} />
          </Link>
          <h1 className="drv-title">{title}</h1>
          <span className={`drv-chip is-${status}`}>{statusChip}</span>
        </div>

        {active && !otherTab && (
          <section className="drv-next" aria-live="polite">
            {t.server?.atFinalStop ? (
              <p className="drv-next-name">Bạn đã đến nơi — Kết thúc chuyến?</p>
            ) : nextStop ? (
              <>
                <div className="drv-next-badge">{nextStop.seq + 1}</div>
                <div className="drv-next-body">
                  <p className="drv-kicker">Điểm tiếp theo</p>
                  <p className="drv-next-name">{nextStop.name}</p>
                </div>
                <div className="drv-next-dist">
                  {kmNum(nextStop.remainingM)}
                  <small>km</small>
                </div>
              </>
            ) : t.server ? (
              <p className="drv-next-name">Đã qua điểm cuối — Kết thúc chuyến?</p>
            ) : (
              <p className="drv-next-wait">Đang chờ vị trí đầu tiên…</p>
            )}
          </section>
        )}
        {active && progress?.offRoute && <p className="drv-offroute">Đang lệch khỏi lộ trình</p>}
      </div>

      <div
        className="drv-camera"
        role="group"
        aria-label="Khung nhìn bản đồ"
        style={{ bottom: pad.bottom }}
        hidden={navMode}
      >
        <button type="button" onClick={showOverview} aria-pressed={camera.mode === 'overview'} className="drv-cam-btn">
          <svg viewBox="0 0 24 24" aria-hidden>
            <path d="M4 8V4h4M20 8V4h-4M4 16v4h4M20 16v4h-4" />
            <path d="M7.5 15.5c2-5 3.5 1 5.5-3s3-2 3.5-3" />
          </svg>
          <span>Toàn tuyến</span>
        </button>
        {active && (
          <button
            type="button"
            onClick={followCar}
            disabled={!car}
            aria-pressed={camera.mode === 'follow'}
            className="drv-cam-btn"
          >
            <svg viewBox="0 0 24 24" aria-hidden>
              <circle cx="12" cy="12" r="3.5" />
              <path d="M12 2.5v4M12 17.5v4M2.5 12h4M17.5 12h4" />
            </svg>
            <span>Theo xe</span>
          </button>
        )}
      </div>

      <section
        ref={sheetRef}
        id="drv-sheet"
        className={`drv-sheet ${navMode ? 'is-nav' : ''}`}
        hidden={navMode && !sheetOpen}
      >
        {otherTab && <p className="drv-alert is-warn">Trang tài xế của chuyến này đang mở ở tab khác.</p>}
        {t.sessionExpired && (
          <p className="drv-alert is-bad">
            Phiên đăng nhập đã hết hạn.{' '}
            <a href="/login" target="_blank" rel="noopener" className="underline">
              Đăng nhập lại
            </a>
          </p>
        )}
        {t.storageError && <p className="drv-alert is-bad">Không lưu được vị trí trên máy.</p>}

        <div className="drv-stats">
          {active ? (
            <>
              <div>
                <p className="drv-kicker">Đã đi</p>
                <p className="drv-stat">
                  {kmNum(doneM)}
                  <small> km</small>
                </p>
              </div>
              <div>
                <p className="drv-kicker">Còn lại</p>
                <p className="drv-stat">
                  {kmNum(remainingM)}
                  <small> km</small>
                </p>
              </div>
              <div>
                <p className="drv-kicker">Đến đích</p>
                <p className="drv-stat">{progress?.etaFinalAt ? hhmm(progress.etaFinalAt) : '—'}</p>
              </div>
            </>
          ) : (
            <>
              <div>
                <p className="drv-kicker">Quãng đường</p>
                <p className="drv-stat">
                  {kmNum(totalDistanceM)}
                  <small> km</small>
                </p>
              </div>
              <div>
                <p className="drv-kicker">Điểm dừng</p>
                <p className="drv-stat">{stops.length}</p>
              </div>
              <div>
                <p className="drv-kicker">Nghỉ dự kiến</p>
                <p className="drv-stat">
                  {totalDwellMin}
                  <small> phút</small>
                </p>
              </div>
            </>
          )}
        </div>

        <RouteRibbon stops={stops} totalM={totalDistanceM} doneM={doneM} nextSeq={nextSeq} />

        <button
          type="button"
          className="drv-list-toggle"
          aria-expanded={listOpen}
          aria-controls="drv-stops"
          onClick={() => setListOpen((o) => !o)}
        >
          <span>Lộ trình · {stops.length} điểm</span>
          <span aria-hidden>{listOpen ? '▾' : '▸'}</span>
        </button>
        {listOpen && (
          <ol id="drv-stops" className="drv-stops">
            {stops.map((s) => {
              const state = nextSeq !== null && s.seq < nextSeq ? 'is-done' : s.seq === nextSeq ? 'is-next' : '';
              const ahead = s.atM - doneM;
              return (
                <li key={s.seq} className={state}>
                  <span className="drv-stop-num">{s.seq + 1}</span>
                  <span className="drv-stop-name">
                    {s.name}
                    {s.dwellMin > 0 && <small> · nghỉ {s.dwellMin} phút</small>}
                  </span>
                  <span className="drv-stop-km">
                    {state === 'is-done' ? 'Đã qua' : active && ahead > 0 ? `còn ${kmText(ahead)}` : kmText(s.atM)}
                  </span>
                </li>
              );
            })}
          </ol>
        )}

        {active && !otherTab && (
          <>
            {t.serverIgnoring && (
              <p className="drv-alert is-warn">Máy chủ đang bỏ qua vị trí — kiểm tra giờ trên điện thoại.</p>
            )}
            {t.tripNotActive && <p className="drv-alert is-bad">Chuyến không còn ở trạng thái đang chạy.</p>}
            {t.wakeLockWarning && <p className="drv-alert is-warn">Giữ màn hình bật trong suốt chuyến đi.</p>}
            {t.geoProblem === 'denied' && <GeoHelp />}
            {t.geoProblem === 'unavailable' && (
              <p className="drv-alert is-bad">Không lấy được vị trí GPS. Kiểm tra GPS của máy.</p>
            )}
            {finishStep.kind === 'leftover' && (
              <p className="drv-alert is-warn">Còn {finishStep.count} điểm chưa gửi được. Kết thúc vẫn sẽ xoá chúng.</p>
            )}
            <button
              onClick={finish}
              disabled={busy || t.tabLock !== 'held'}
              className={`drv-btn ${finishStep.kind === 'idle' ? 'is-ghost' : 'is-stop'}`}
            >
              {busy && finishStep.kind === 'confirm' ? 'Đang gửi nốt vị trí…' : finishLabel}
            </button>
            {finishStep.kind === 'leftover' && !busy && (
              <button onClick={() => setFinishStep({ kind: 'idle' })} className="drv-btn is-ghost">
                Chưa kết thúc, tiếp tục gửi
              </button>
            )}
          </>
        )}

        {status === 'planned' && (
          <button onClick={start} disabled={busy || t.tabLock !== 'held'} className="drv-btn is-go">
            Bắt đầu chuyến
          </button>
        )}

        {finished && <p className="drv-done">Chuyến đã kết thúc.</p>}
        {error && <p className="drv-alert is-bad">{error}</p>}
      </section>
    </main>
  );
}
