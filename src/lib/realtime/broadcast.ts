import 'server-only';
import { publicEnv, requireServerEnv } from '@/lib/env';
import type { ViewerSnapshot } from '@/lib/viewer/snapshot';
import { channelName, SNAPSHOT_EVENT } from './channel';

export const BROADCAST_TIMEOUT_MS = 3000;

/** Gửi snapshot qua REST của Supabase Realtime. Best-effort: mọi lỗi chỉ ghi log vì người xem còn polling dự phòng. */
export async function broadcastSnapshot(shareToken: string, snapshot: ViewerSnapshot): Promise<void> {
  try {
    const key = requireServerEnv('SUPABASE_SERVICE_ROLE_KEY');
    const res = await fetch(`${publicEnv.supabaseUrl}/realtime/v1/api/broadcast`, {
      method: 'POST',
      headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        messages: [{ topic: channelName(shareToken), event: SNAPSHOT_EVENT, payload: snapshot, private: false }],
      }),
      signal: AbortSignal.timeout(BROADCAST_TIMEOUT_MS),
    });
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      console.error('broadcast thất bại', res.status, text.slice(0, 200));
    } else {
      await res.body?.cancel().catch(() => {});
    }
  } catch (e) {
    console.error('broadcast lỗi', e);
  }
}
