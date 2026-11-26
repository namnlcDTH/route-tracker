'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';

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
    <section className="space-y-2">
      <span className="label">Link cho người thân</span>
      <input readOnly value={shareUrl} data-testid="share-url" className="input w-full" />
      <div className="flex gap-2">
        <button onClick={copy} className="btn-secondary">
          {copied ? 'Đã copy' : 'Copy link chia sẻ'}
        </button>
        <button onClick={regenerate} disabled={busy} className="btn-secondary">
          Tạo lại link chia sẻ
        </button>
      </div>
      {error && <p className="text-sm text-red-700">{error}</p>}
    </section>
  );
}
