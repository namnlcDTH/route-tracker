import { describe, expect, it, vi } from 'vitest';
import { createPositionQueue, type KV } from './queue';
import { flushOnce } from './sender';

const memoryKV = (): KV => {
  const m = new Map<string, unknown>();
  return { get: async <T>(k: string) => m.get(k) as T | undefined, set: async (k: string, v: unknown) => void m.set(k, v) };
};
const p = { lat: 10, lng: 106, speedMps: null, heading: null, accuracyM: 5, recordedAt: '2026-12-01T00:00:00.000Z' };

async function queueWith(n: number) {
  const q = createPositionQueue('t1', memoryKV());
  for (let i = 0; i < n; i++) await q.push(p);
  return q;
}

describe('flushOnce', () => {
  it('hàng đợi rỗng', async () => {
    const f = vi.fn();
    expect(await flushOnce(await queueWith(0), 't1', f as unknown as typeof fetch)).toEqual({ kind: 'empty' });
    expect(f).not.toHaveBeenCalled();
  });
  it('gửi tối đa 50 điểm, thành công thì xoá khỏi hàng đợi', async () => {
    const q = await queueWith(60);
    const f = vi.fn(async () => Response.json({ accepted: 50 }));
    const r = await flushOnce(q, 't1', f as unknown as typeof fetch);
    expect(r.kind).toBe('sent');
    expect(JSON.parse((f.mock.calls[0] as unknown as [string, RequestInit])[1].body as string).positions).toHaveLength(50);
    expect(await q.size()).toBe(10);
  });
  it('lỗi mạng hoặc 5xx thì giữ nguyên để gửi lại', async () => {
    const q = await queueWith(3);
    expect((await flushOnce(q, 't1', vi.fn(async () => { throw new Error('offline'); }) as unknown as typeof fetch)).kind).toBe('retry');
    expect((await flushOnce(q, 't1', vi.fn(async () => new Response('', { status: 503 })) as unknown as typeof fetch)).kind).toBe('retry');
    expect(await q.size()).toBe(3);
  });
  it('409 (chuyến không chạy) thì xoá hàng đợi', async () => {
    const q = await queueWith(3);
    const r = await flushOnce(q, 't1', vi.fn(async () => new Response('', { status: 409 })) as unknown as typeof fetch);
    expect(r.kind).toBe('stopped');
    expect(await q.size()).toBe(0);
  });
  it('400 (dữ liệu hỏng) thì bỏ lô đó để không kẹt', async () => {
    const q = await queueWith(3);
    const r = await flushOnce(q, 't1', vi.fn(async () => new Response('', { status: 400 })) as unknown as typeof fetch);
    expect(r.kind).toBe('dropped');
    expect(await q.size()).toBe(0);
  });
});
