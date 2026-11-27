'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Icon } from '@/components/ui/Icon';

export function ShareControls({ tripId, shareUrl }: { tripId: string; shareUrl: string }) {
  const router = useRouter();
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const copy = async () => {
    setError(null);
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setError('Không copy được, hãy chọn và copy thủ công');
    }
  };

  const regenerate = async () => {
    if (!confirm('Link cũ sẽ không dùng được nữa. Tiếp tục?')) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/trips/${tripId}/share-token`, { method: 'POST' });
      if (!res.ok) {
        setError('Không tạo lại được link chia sẻ.');
        return;
      }
      router.refresh();
    } catch {
      setError('Không tạo lại được link chia sẻ. Kiểm tra kết nối mạng.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="card grid gap-3" aria-labelledby="share-title">
      <h2 id="share-title" className="kicker">
        Link cho người thân
      </h2>
      <p className="muted text-sm">Người nhận xem được vị trí xe, giờ đến dự kiến và nhận thông báo, không cần đăng nhập.</p>
      <input
        readOnly
        value={shareUrl}
        data-testid="share-url"
        aria-label="Link chia sẻ"
        onFocus={(e) => e.currentTarget.select()}
        className="input num w-full"
      />
      <div className="flex flex-wrap gap-2">
        <button onClick={copy} className={copied ? 'btn-primary btn-sm' : 'btn-secondary btn-sm'}>
          <Icon name={copied ? 'check' : 'copy'} size={16} />
          {copied ? 'Đã copy' : 'Copy link chia sẻ'}
        </button>
        <button onClick={regenerate} disabled={busy} className="btn-ghost btn-sm">
          <Icon name="refresh" size={16} />
          Tạo lại link chia sẻ
        </button>
      </div>
      {error && <p className="note is-bad">{error}</p>}
    </section>
  );
}
