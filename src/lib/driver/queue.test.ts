import { describe, expect, it } from 'vitest';
import { createPositionQueue, type KV } from './queue';

const memoryKV = (init?: Record<string, unknown>): KV & { raw: Map<string, unknown> } => {
  const m = new Map<string, unknown>(Object.entries(init ?? {}));
  return {
    raw: m,
    get: async <T>(k: string) => m.get(k) as T | undefined,
    set: async (k: string, v: unknown) => void m.set(k, v),
  };
};
const p = (i: number) => ({ lat: 10, lng: 106 + i, speedMps: null, heading: null, accuracyM: 5, recordedAt: `2026-12-01T00:00:0${i}.000Z` });

describe('createPositionQueue', () => {
  it('push / peek / dropThrough theo thứ tự', async () => {
    const q = createPositionQueue('t1', memoryKV());
    await Promise.all([q.push(p(1)), q.push(p(2)), q.push(p(3))]);
    expect(await q.size()).toBe(3);
    const batch = await q.peek(2);
    expect(batch.items.map((x) => x.lng)).toEqual([107, 108]);
    expect(batch.throughSeq).not.toBeNull();
    expect(await q.dropThrough(batch.throughSeq!)).toBe(1);
    expect((await q.peek(50)).items.map((x) => x.lng)).toEqual([109]);
  });
  it('peek hàng đợi rỗng trả throughSeq null', async () => {
    const q = createPositionQueue('t1', memoryKV());
    expect(await q.peek(50)).toEqual({ items: [], throughSeq: null });
  });
  it('dropThrough hai lần cùng một lô không xoá thêm điểm chưa gửi', async () => {
    const q = createPositionQueue('t1', memoryKV());
    for (let i = 1; i <= 4; i++) await q.push(p(i));
    const a = await q.peek(2);
    const b = await q.peek(2);
    await q.dropThrough(a.throughSeq!);
    await q.dropThrough(b.throughSeq!);
    expect((await q.peek(50)).items.map((x) => x.lng)).toEqual([109, 110]);
  });
  it('seq tăng đơn điệu kể cả sau khi xoá hết và tạo lại hàng đợi', async () => {
    const kv = memoryKV();
    const q1 = createPositionQueue('t1', kv);
    await q1.push(p(1));
    const first = await q1.peek(1);
    await q1.dropThrough(first.throughSeq!);
    const q2 = createPositionQueue('t1', kv);
    await q2.push(p(2));
    const second = await q2.peek(1);
    expect(second.throughSeq!).toBeGreaterThan(first.throughSeq!);
  });
  it('đọc được định dạng cũ (mảng thuần)', async () => {
    const kv = memoryKV({ 'positions:t1': [p(1), p(2)] });
    const q = createPositionQueue('t1', kv);
    expect(await q.size()).toBe(2);
    await q.push(p(3));
    const all = await q.peek(50);
    expect(all.items.map((x) => x.lng)).toEqual([107, 108, 109]);
    await q.dropThrough((await q.peek(1)).throughSeq!);
    expect((await q.peek(50)).items.map((x) => x.lng)).toEqual([108, 109]);
  });
  it.each([
    ['chuỗi', 'garbage'],
    ['object thiếu items', { nextSeq: 3 }],
    ['nextSeq không phải số', { nextSeq: 'x', items: [] }],
    ['items không phải mảng', { nextSeq: 2, items: {} }],
  ])('dữ liệu hỏng (%s) thì bắt đầu lại', async (_, bad) => {
    const q = createPositionQueue('t1', memoryKV({ 'positions:t1': bad }));
    expect(await q.size()).toBe(0);
    await q.push(p(1));
    expect((await q.peek(50)).items.map((x) => x.lng)).toEqual([107]);
  });
  it('mỗi chuyến một hàng đợi riêng', async () => {
    const kv = memoryKV();
    await createPositionQueue('a', kv).push(p(1));
    expect(await createPositionQueue('b', kv).size()).toBe(0);
  });
  it('clear', async () => {
    const q = createPositionQueue('t1', memoryKV());
    await q.push(p(1));
    await q.clear();
    expect(await q.size()).toBe(0);
  });
});
