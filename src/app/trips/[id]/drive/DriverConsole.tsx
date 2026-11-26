'use client';

import { useEffect, useRef, useState } from 'react';
import type { TripStatus } from '@/lib/db/mappers';
import { kmText } from '@/lib/viewer/format';
import type { SpeedRoute } from '@/lib/speed/zones';
import { SpeedPanel } from '@/components/SpeedPanel';
import { SpeedAlerts } from './SpeedAlerts';
import { useDriverTracking } from './useDriverTracking';

const CONFIRM_RESET_MS = 5_000;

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

/** Bước kết thúc: idle → confirm (bấm lần 2) → leftover (còn điểm chưa gửi, cần bấm thêm). */
type FinishStep = { kind: 'idle' } | { kind: 'confirm' } | { kind: 'leftover'; count: number };

export function DriverConsole({
  tripId,
  title,
  initialStatus,
  speedRoute,
}: {
  tripId: string;
  title: string;
  initialStatus: TripStatus;
  speedRoute: SpeedRoute | null;
}) {
  const [status, setStatus] = useState<TripStatus>(initialStatus);
  const [finishStep, setFinishStep] = useState<FinishStep>({ kind: 'idle' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const confirmTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const mountedRef = useRef(false);
  const t = useDriverTracking(tripId, status);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      clearTimeout(confirmTimer.current);
    };
  }, []);

  const start = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/trips/${tripId}/start`, { method: 'POST' });
      if (res.ok) setStatus('active');
      else setError((await res.json().catch(() => ({}))).message ?? 'Không bắt đầu được chuyến.');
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

  const nextStop = t.server?.nextStop;
  const otherTab = t.tabLock === 'other-tab';
  const finishLabel =
    finishStep.kind === 'leftover'
      ? 'Kết thúc dù còn điểm chưa gửi'
      : finishStep.kind === 'confirm'
        ? 'Bấm lần nữa để kết thúc'
        : 'Kết thúc chuyến';

  return (
    <main className="mx-auto max-w-md space-y-4 p-4">
      <h1 className="text-lg font-semibold">{title}</h1>

      {otherTab && (
        <p className="rounded border border-amber-300 p-3 text-amber-800">Trang tài xế của chuyến này đang mở ở tab khác.</p>
      )}

      {t.sessionExpired && (
        <p className="rounded border border-red-300 p-3 text-red-700">
          Phiên đăng nhập đã hết hạn.{' '}
          <a href="/login" target="_blank" rel="noopener" className="underline">
            Đăng nhập lại
          </a>
        </p>
      )}

      {t.storageError && <p className="text-red-700">Không lưu được vị trí trên máy.</p>}

      {status === 'planned' && (
        <button onClick={start} disabled={busy || t.tabLock !== 'held'} className="btn-primary w-full">
          Bắt đầu chuyến
        </button>
      )}

      {status === 'active' && !otherTab && (
        <>
          {speedRoute ? (
            <SpeedAlerts
              route={speedRoute}
              active={t.tabLock === 'held'}
              fallbackSpeedKmh={t.gpsSpeedKmh ?? t.server?.progress.speedKmh ?? null}
            />
          ) : (
            <SpeedPanel
              speedKmh={t.gpsSpeedKmh ?? t.server?.progress.speedKmh ?? null}
              limit={null}
              offRoute={false}
              overspeed={false}
              muted
              onToggleMute={() => undefined}
              audioReady
              onEnableAudio={() => undefined}
            />
          )}
          <div className="rounded border p-3">
            {t.server?.atFinalStop ? (
              <p className="font-semibold">Bạn đã đến nơi — Kết thúc chuyến?</p>
            ) : nextStop ? (
              <p>
                Điểm tiếp theo: <b>{nextStop.seq + 1}. {nextStop.name}</b> — còn {kmText(nextStop.remainingM)}
              </p>
            ) : t.server ? (
              <p className="font-semibold">Đã qua điểm cuối — Kết thúc chuyến?</p>
            ) : (
              <p>Đang chờ vị trí đầu tiên…</p>
            )}
            {t.server?.progress.offRoute && <p className="text-amber-700">Đang lệch khỏi lộ trình</p>}
          </div>
          <p data-testid="send-status" className="text-sm">
            {t.pending === 0
              ? `Đã gửi${t.lastSentAt ? ` lúc ${new Date(t.lastSentAt).toLocaleTimeString('vi-VN')}` : ''}`
              : `Đang chờ gửi ${t.pending} điểm`}
          </p>
          {t.serverIgnoring && (
            <p className="text-amber-700">Máy chủ đang bỏ qua vị trí — kiểm tra giờ trên điện thoại.</p>
          )}
          {t.tripNotActive && <p className="text-red-700">Chuyến không còn ở trạng thái đang chạy.</p>}
          {t.wakeLockWarning && <p className="text-amber-700">Giữ màn hình bật trong suốt chuyến đi.</p>}
          {t.geoProblem === 'denied' && <GeoHelp />}
          {t.geoProblem === 'unavailable' && <p className="text-red-700">Không lấy được vị trí GPS. Kiểm tra GPS của máy.</p>}
          {finishStep.kind === 'leftover' && (
            <p className="text-amber-700">
              Còn {finishStep.count} điểm chưa gửi được. Kết thúc vẫn sẽ xoá chúng.
            </p>
          )}
          <button
            onClick={finish}
            disabled={busy || t.tabLock !== 'held'}
            className={`${finishStep.kind === 'idle' ? 'btn-secondary' : 'btn-danger'} w-full`}
          >
            {busy && finishStep.kind === 'confirm' ? 'Đang gửi nốt vị trí…' : finishLabel}
          </button>
          {finishStep.kind === 'leftover' && !busy && (
            <button onClick={() => setFinishStep({ kind: 'idle' })} className="btn-secondary w-full">
              Chưa kết thúc, tiếp tục gửi
            </button>
          )}
        </>
      )}

      {status === 'finished' && <p>Chuyến đã kết thúc.</p>}
      {error && <p className="text-red-700">{error}</p>}
    </main>
  );
}
