import type { PositionsResponse } from '@/lib/api-types';
import type { PositionQueue } from './queue';

export const BATCH_SIZE = 50;

export type SendOutcome =
  | { kind: 'empty' }
  | { kind: 'sent'; count: number; body: PositionsResponse }
  | { kind: 'retry' }
  | { kind: 'dropped' }
  | { kind: 'stopped' };

export async function flushOnce(queue: PositionQueue, tripId: string, fetchImpl: typeof fetch = fetch): Promise<SendOutcome> {
  const batch = await queue.peek(BATCH_SIZE);
  if (batch.length === 0) return { kind: 'empty' };

  let res: Response;
  try {
    res = await fetchImpl(`/api/trips/${tripId}/positions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ positions: batch }),
    });
  } catch {
    return { kind: 'retry' };
  }

  if (res.status === 409) {
    await queue.clear();
    return { kind: 'stopped' };
  }
  if (res.status === 400) {
    await queue.drop(batch.length);
    return { kind: 'dropped' };
  }
  if (!res.ok) return { kind: 'retry' };

  await queue.drop(batch.length);
  return { kind: 'sent', count: batch.length, body: (await res.json()) as PositionsResponse };
}
