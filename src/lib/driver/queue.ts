import type { PositionInput } from '@/lib/progress/types';

export interface KV {
  get<T>(key: string): Promise<T | undefined>;
  set(key: string, value: unknown): Promise<void>;
}

/** Hàng đợi vị trí chưa gửi, lưu trong IndexedDB (qua KV). Mọi thao tác chạy tuần tự. */
export function createPositionQueue(tripId: string, kv: KV) {
  const key = `positions:${tripId}`;
  let chain: Promise<unknown> = Promise.resolve();
  const serial = <T>(fn: () => Promise<T>): Promise<T> => {
    const run = chain.then(fn, fn);
    chain = run.catch(() => undefined);
    return run;
  };
  const read = async () => (await kv.get<PositionInput[]>(key)) ?? [];

  return {
    push: (p: PositionInput) =>
      serial(async () => {
        const q = await read();
        q.push(p);
        await kv.set(key, q);
        return q.length;
      }),
    peek: (n: number) => serial(async () => (await read()).slice(0, n)),
    drop: (n: number) =>
      serial(async () => {
        const rest = (await read()).slice(n);
        await kv.set(key, rest);
        return rest.length;
      }),
    size: () => serial(async () => (await read()).length),
    clear: () => serial(() => kv.set(key, [])),
  };
}

export type PositionQueue = ReturnType<typeof createPositionQueue>;
