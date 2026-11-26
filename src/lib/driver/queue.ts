import type { PositionInput } from '@/lib/progress/types';

export interface KV {
  get<T>(key: string): Promise<T | undefined>;
  set(key: string, value: unknown): Promise<void>;
}

interface Item {
  seq: number;
  p: PositionInput;
}
interface Stored {
  nextSeq: number;
  items: Item[];
}

export interface PeekResult {
  items: PositionInput[];
  /** seq của điểm cuối trong lô; truyền cho dropThrough sau khi gửi xong. */
  throughSeq: number | null;
}

/**
 * Hàng đợi vị trí chưa gửi, lưu trong IndexedDB (qua KV). Mọi thao tác chạy tuần tự.
 * Mỗi điểm có seq tăng đơn điệu nên việc xoá dựa trên danh tính (≤ seq), không theo số lượng:
 * xoá cùng một lô hai lần không làm mất điểm mới.
 */
export function createPositionQueue(tripId: string, kv: KV) {
  const key = `positions:${tripId}`;
  let chain: Promise<unknown> = Promise.resolve();
  const serial = <T>(fn: () => Promise<T>): Promise<T> => {
    const run = chain.then(fn, fn);
    chain = run.catch(() => undefined);
    return run;
  };
  const read = async (): Promise<Stored> => {
    const raw = await kv.get<Stored | PositionInput[]>(key);
    if (!raw) return { nextSeq: 1, items: [] };
    if (Array.isArray(raw)) {
      // Định dạng cũ: mảng PositionInput thuần → gán seq mới.
      return { nextSeq: raw.length + 1, items: raw.map((p, i) => ({ seq: i + 1, p })) };
    }
    if (
      typeof raw === 'object' &&
      typeof (raw as Stored).nextSeq === 'number' &&
      Number.isFinite((raw as Stored).nextSeq) &&
      Array.isArray((raw as Stored).items)
    ) {
      return raw;
    }
    // Dữ liệu không nhận ra → bắt đầu lại thay vì lỗi mãi.
    return { nextSeq: 1, items: [] };
  };

  return {
    push: (p: PositionInput) =>
      serial(async () => {
        const s = await read();
        s.items.push({ seq: s.nextSeq, p });
        s.nextSeq += 1;
        await kv.set(key, s);
        return s.items.length;
      }),
    peek: (n: number) =>
      serial(async (): Promise<PeekResult> => {
        const batch = (await read()).items.slice(0, n);
        return { items: batch.map((x) => x.p), throughSeq: batch.length ? batch[batch.length - 1].seq : null };
      }),
    /** Xoá mọi điểm có seq ≤ throughSeq. Trả về số điểm còn lại. */
    dropThrough: (throughSeq: number) =>
      serial(async () => {
        const s = await read();
        s.items = s.items.filter((x) => x.seq > throughSeq);
        await kv.set(key, s);
        return s.items.length;
      }),
    size: () => serial(async () => (await read()).items.length),
    clear: () =>
      serial(async () => {
        const s = await read();
        await kv.set(key, { nextSeq: s.nextSeq, items: [] } satisfies Stored);
      }),
  };
}

export type PositionQueue = ReturnType<typeof createPositionQueue>;
