'use client';

import { useEffect, useState } from 'react';
import { isIos, sameKey, urlBase64ToUint8Array } from '@/lib/push/client';
import { Icon } from '@/components/ui/Icon';

const VAPID_PUBLIC_KEY = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? '';
const SW_SCOPE = '/t/';

type State = 'checking' | 'finished' | 'unsupported' | 'ios-install' | 'denied' | 'off' | 'on' | 'busy';

function isStandalone(): boolean {
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

function pushSupported(): boolean {
  return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
}

const appKey = () => urlBase64ToUint8Array(VAPID_PUBLIC_KEY);

function postSub(token: string, sub: PushSubscription): Promise<Response> {
  return fetch(`/api/t/${token}/push`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(sub.toJSON()),
  });
}

async function apiError(r: Response, fallback: string): Promise<Error> {
  const body = (await r.json().catch(() => ({}))) as { message?: string };
  return new Error(body.message ?? fallback);
}

export function NotifyButton({ token }: { token: string }) {
  const [state, setState] = useState<State>('checking');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (VAPID_PUBLIC_KEY === '') {
        if (!cancelled) setState('unsupported');
        return;
      }
      if (!pushSupported()) {
        const ios = isIos(navigator.userAgent, navigator.platform, navigator.maxTouchPoints);
        if (!cancelled) setState(ios && !isStandalone() ? 'ios-install' : 'unsupported');
        return;
      }
      if (Notification.permission === 'denied') {
        if (!cancelled) setState('denied');
        return;
      }
      if (Notification.permission !== 'granted') {
        if (!cancelled) setState('off');
        return;
      }
      const reg = await navigator.serviceWorker.getRegistration(SW_SCOPE);
      let sub = (await reg?.pushManager.getSubscription()) ?? null;
      if (sub && !sameKey(sub.options.applicationServerKey, appKey())) {
        await sub.unsubscribe().catch(() => undefined);
        sub = null;
      }
      if (!sub) {
        if (!cancelled) setState('off');
        return;
      }
      // Một đăng ký trình duyệt dùng chung cho mọi chuyến: đồng bộ lại cho chuyến này.
      const r = await postSub(token, sub);
      if (cancelled) return;
      setState(r.status === 201 ? 'on' : r.status === 409 ? 'finished' : 'off');
    })().catch(() => !cancelled && setState('off'));
    return () => {
      cancelled = true;
    };
  }, [token]);

  const enable = async () => {
    setError(null);
    setState('busy');
    try {
      // Phải gọi ngay trong thao tác bấm (iOS).
      const permission = await Notification.requestPermission();
      if (permission !== 'granted') {
        setState(permission === 'denied' ? 'denied' : 'off');
        return;
      }
      const reg = await navigator.serviceWorker.register('/sw.js', { scope: SW_SCOPE });
      await navigator.serviceWorker.ready;
      let sub = await reg.pushManager.getSubscription();
      if (sub && !sameKey(sub.options.applicationServerKey, appKey())) {
        await sub.unsubscribe();
        sub = null;
      }
      sub ??= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: appKey() });
      const r = await postSub(token, sub);
      // Không huỷ đăng ký trình duyệt khi lỗi: có thể đang dùng cho chuyến khác.
      if (!r.ok) throw await apiError(r, 'Không bật được thông báo.');
      setState('on');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không bật được thông báo.');
      setState('off');
    }
  };

  const disable = async () => {
    setError(null);
    setState('busy');
    try {
      const reg = await navigator.serviceWorker.getRegistration(SW_SCOPE);
      const sub = await reg?.pushManager.getSubscription();
      if (sub) {
        // Chỉ xoá dòng của chuyến này; đăng ký trình duyệt có thể đang dùng cho chuyến khác.
        const r = await fetch(`/api/t/${token}/push`, {
          method: 'DELETE',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ endpoint: sub.endpoint }),
        });
        if (!r.ok) throw new Error('delete failed');
      }
      setState('off');
    } catch {
      setError('Không tắt được thông báo. Thử lại.');
      setState('on');
    }
  };

  if (state === 'checking' || state === 'finished') return null;
  if (state === 'unsupported') return <p className="muted text-sm">Trình duyệt này không hỗ trợ thông báo.</p>;
  if (state === 'ios-install')
    return (
      <div className="notify text-sm" data-testid="ios-install-help">
        <span className="kicker">Thông báo trên iPhone</span>
        <p>
          Bấm nút <b>Chia sẻ</b> → <b>Thêm vào MH chính</b>, rồi mở trang từ biểu tượng mới và bấm &quot;Nhận thông
          báo&quot;.
        </p>
      </div>
    );
  if (state === 'denied') return <p className="note is-warn">Bạn đã chặn thông báo. Bật lại trong cài đặt trình duyệt.</p>;

  return (
    <div className={`notify ${state === 'on' ? 'is-on' : ''}`}>
      {state === 'on' ? (
        <div className="notify-row">
          <span className="inline-flex items-center gap-2 font-medium">
            <Icon name="bell" /> Đã bật thông báo
          </span>
          <button type="button" onClick={disable} className="btn-secondary btn-sm">
            Tắt thông báo
          </button>
        </div>
      ) : (
        <>
          <div className="notify-row">
            <p className="muted text-sm">Báo khi khởi hành, đến/rời điểm dừng và sắp đến nơi.</p>
            <button type="button" onClick={enable} disabled={state === 'busy'} className="btn-primary btn-sm">
              Nhận thông báo
            </button>
          </div>
        </>
      )}
      {error && <p className="note is-bad">{error}</p>}
    </div>
  );
}
