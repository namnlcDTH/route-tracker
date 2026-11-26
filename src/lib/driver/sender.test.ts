import { describe, expect, it, vi } from 'vitest';
import { createPositionQueue, type KV } from './queue';
import { flushOnce } from './sender';

const memoryKV = (): KV => {
  const m = new Map<string, unknown>();
  return { get: async <T>(k: string) => m.get(k) as T | undefined, set: async (k: string, v: unknown) => void m.set(k, v) };
};
const pt = (i: number) => ({ lat: 10, lng: 106 + i / 1000, speedMps: null, heading: null, accuracyM: 5, recordedAt: new Date(Date.UTC(2026, 11, 1) + i * 1000).toISOString() });

async function queueWith(n: number) {
  const q = createPositionQueue('t1', memoryKV());
  for (let i = 0; i < n; i++) await q.push(pt(i));
  return q;
}
const asFetch = (f: unknown) => f as typeof fetch;
const status = (s: number, body = '') => vi.fn(async () => new Response(body, { status: s }));

describe('flushOnce', () => {
  it('hàng đợi rỗng', async () => {
    const f = vi.fn();
    expect(await flushOnce(await queueWith(0), 't1', asFetch(f))).toEqual({ kind: 'empty' });
    expect(f).not.toHaveBeenCalled();
  });
  it('gửi tối đa 50 điểm, thành công thì xoá khỏi hàng đợi', async () => {
    const q = await queueWith(60);
    const f = vi.fn(async () => Response.json({ accepted: 50 }));
    const r = await flushOnce(q, 't1', asFetch(f));
    expect(r.kind).toBe('sent');
    expect(JSON.parse((f.mock.calls[0] as unknown as [string, RequestInit])[1].body as string).positions).toHaveLength(50);
    expect(await q.size()).toBe(10);
  });
  it('lỗi mạng hoặc 5xx thì giữ nguyên để gửi lại', async () => {
    const q = await queueWith(3);
    expect((await flushOnce(q, 't1', asFetch(vi.fn(async () => { throw new Error('offline'); })))).kind).toBe('retry');
    expect((await flushOnce(q, 't1', asFetch(status(503)))).kind).toBe('retry');
    expect(await q.size()).toBe(3);
  });
  it('409 (chuyến không chạy) thì xoá hàng đợi', async () => {
    const q = await queueWith(3);
    const r = await flushOnce(q, 't1', asFetch(status(409)));
    expect(r.kind).toBe('stopped');
    expect(await q.size()).toBe(0);
  });
  it('404 (không có chuyến) thì dừng và xoá hàng đợi', async () => {
    const q = await queueWith(3);
    const r = await flushOnce(q, 't1', asFetch(status(404)));
    expect(r.kind).toBe('stopped');
    expect(await q.size()).toBe(0);
  });
  it.each([401, 403])('%i (hết phiên) thì giữ hàng đợi', async (s) => {
    const q = await queueWith(3);
    const r = await flushOnce(q, 't1', asFetch(status(s)));
    expect(r).toEqual({ kind: 'unauthorized' });
    expect(await q.size()).toBe(3);
  });
  it('400 (dữ liệu hỏng) thì bỏ lô đó, báo số điểm và ghi cảnh báo', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const q = await queueWith(3);
    const r = await flushOnce(q, 't1', asFetch(status(400, 'x'.repeat(500))));
    expect(r).toEqual({ kind: 'dropped', count: 3 });
    expect(await q.size()).toBe(0);
    expect(warn).toHaveBeenCalledTimes(1);
    const logged = warn.mock.calls[0].map(String).join(' ');
    expect(logged).toContain('x'.repeat(200));
    expect(logged).not.toContain('x'.repeat(201));
    warn.mockRestore();
  });
  it('hai lần flush chồng nhau chỉ gửi một lần và không mất điểm chưa gửi', async () => {
    const q = await queueWith(60);
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const f = vi.fn(async () => {
      await gate;
      return Response.json({ accepted: 50 });
    });
    const a = flushOnce(q, 't1', asFetch(f));
    const b = flushOnce(q, 't1', asFetch(f));
    // điểm mới đến trong lúc đang gửi
    await q.push(pt(100));
    await q.push(pt(101));
    release();
    const [ra, rb] = await Promise.all([a, b]);
    expect(f).toHaveBeenCalledTimes(1);
    expect(ra).toBe(rb);
    expect(ra.kind).toBe('sent');
    const rest = (await q.peek(50)).items;
    expect(rest).toHaveLength(12);
    expect(rest.slice(-2).map((x) => x.recordedAt)).toEqual([pt(100).recordedAt, pt(101).recordedAt]);
    // sau khi xong, lần flush tiếp theo gửi tiếp phần còn lại
    const r2 = await flushOnce(q, 't1', asFetch(vi.fn(async () => Response.json({ accepted: 12 }))));
    expect(r2.kind).toBe('sent');
    expect(await q.size()).toBe(0);
  });
});
