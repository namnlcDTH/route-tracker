import { describe, expect, it } from 'vitest';
import { createPositionQueue, type KV } from './queue';

const memoryKV = (): KV => {
  const m = new Map<string, unknown>();
  return {
    get: async <T>(k: string) => m.get(k) as T | undefined,
    set: async (k: string, v: unknown) => void m.set(k, v),
  };
};
const p = (i: number) => ({ lat: 10, lng: 106 + i, speedMps: null, heading: null, accuracyM: 5, recordedAt: `2026-12-01T00:00:0${i}.000Z` });

describe('createPositionQueue', () => {
  it('push / peek / drop theo thứ tự', async () => {
    const q = createPositionQueue('t1', memoryKV());
    await Promise.all([q.push(p(1)), q.push(p(2)), q.push(p(3))]);
    expect(await q.size()).toBe(3);
    expect((await q.peek(2)).map((x) => x.lng)).toEqual([107, 108]);
    expect(await q.drop(2)).toBe(1);
    expect((await q.peek(50)).map((x) => x.lng)).toEqual([109]);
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
