import type { PositionsResponse } from '@/lib/api-types';
import type { PositionQueue } from './queue';

export const BATCH_SIZE = 50;

export type SendOutcome =
  | { kind: 'empty' }
  | { kind: 'sent'; count: number; body: PositionsResponse }
  | { kind: 'retry' }
  | { kind: 'dropped'; count: number }
  | { kind: 'unauthorized' }
  | { kind: 'stopped' };

const inFlight = new WeakMap<PositionQueue, Promise<SendOutcome>>();

/**
 * Gửi tối đa BATCH_SIZE điểm đầu hàng đợi. Single-flight theo từng hàng đợi:
 * gọi chồng nhau khi đang gửi sẽ nhận lại cùng một promise.
 */
export function flushOnce(queue: PositionQueue, tripId: string, fetchImpl: typeof fetch = fetch): Promise<SendOutcome> {
  const running = inFlight.get(queue);
  if (running) return running;
  const run = doFlush(queue, tripId, fetchImpl).finally(() => inFlight.delete(queue));
  inFlight.set(queue, run);
  return run;
}

async function doFlush(queue: PositionQueue, tripId: string, fetchImpl: typeof fetch): Promise<SendOutcome> {
  const { items, throughSeq } = await queue.peek(BATCH_SIZE);
  if (items.length === 0 || throughSeq === null) return { kind: 'empty' };

  let res: Response;
  try {
    res = await fetchImpl(`/api/trips/${tripId}/positions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ positions: items }),
    });
  } catch {
    return { kind: 'retry' };
  }

  if (res.status === 409 || res.status === 404) {
    await queue.clear();
    return { kind: 'stopped' };
  }
  if (res.status === 401 || res.status === 403) return { kind: 'unauthorized' };
  if (res.status === 400) {
    // Dữ liệu sai thì gửi lại cũng sai → bỏ lô để hàng đợi không kẹt.
    const text = await res.text().catch(() => '');
    console.warn('[driver] positions batch rejected (400), dropping', items.length, 'points:', text.slice(0, 200));
    await queue.dropThrough(throughSeq);
    return { kind: 'dropped', count: items.length };
  }
  if (!res.ok) return { kind: 'retry' };

  let body: PositionsResponse;
  try {
    body = (await res.json()) as PositionsResponse;
  } catch {
    return { kind: 'retry' };
  }
  await queue.dropThrough(throughSeq);
  return { kind: 'sent', count: items.length, body };
}
