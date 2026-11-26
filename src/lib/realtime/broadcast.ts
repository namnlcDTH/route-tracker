import 'server-only';
import { publicEnv, requireServerEnv } from '@/lib/env';
import type { ViewerSnapshot } from '@/lib/viewer/snapshot';
import { channelName, SNAPSHOT_EVENT } from './channel';

/** Gửi snapshot qua REST của Supabase Realtime. Lỗi chỉ ghi log: người xem còn polling dự phòng. */
export async function broadcastSnapshot(shareToken: string, snapshot: ViewerSnapshot): Promise<void> {
  const key = requireServerEnv('SUPABASE_SERVICE_ROLE_KEY');
  try {
    const res = await fetch(`${publicEnv.supabaseUrl}/realtime/v1/api/broadcast`, {
      method: 'POST',
      headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        messages: [{ topic: channelName(shareToken), event: SNAPSHOT_EVENT, payload: snapshot }],
      }),
    });
    if (!res.ok) console.error('broadcast thất bại', res.status, await res.text());
  } catch (e) {
    console.error('broadcast lỗi mạng', e);
  }
}
