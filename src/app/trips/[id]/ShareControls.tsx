'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';

export function ShareControls({ tripId, shareUrl }: { tripId: string; shareUrl: string }) {
  const router = useRouter();
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);

  const copy = async () => {
    await navigator.clipboard.writeText(shareUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const regenerate = async () => {
    if (!confirm('Link cũ sẽ không dùng được nữa. Tiếp tục?')) return;
    setBusy(true);
    await fetch(`/api/trips/${tripId}/share-token`, { method: 'POST' });
    setBusy(false);
    router.refresh();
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
    </section>
  );
}
