import type { Maneuver } from '@/lib/routing/types';

export type AnnounceStage = 'far' | 'near' | 'now';

export interface AnnounceInput {
  next: Maneuver;
  distanceM: number;
  speedKmh: number | null;
  offRoute: boolean;
}

/** Ngưỡng (m) theo tốc độ: đường nhanh cần báo sớm hơn. */
export const ANNOUNCE = {
  fastKmh: 70,
  fast: { far: 2000, near: 500, now: 80 },
  city: { far: 500, near: 150, now: 30 },
} as const;

const ORDER: Record<AnnounceStage, number> = { far: 1, near: 2, now: 3 };

export interface Announcer {
  /** Trả mốc cần đọc lúc này (mỗi mốc một lần cho mỗi thao tác), hoặc null. */
  update(i: AnnounceInput): AnnounceStage | null;
}

export function createAnnouncer(): Announcer {
  let key = '';
  let spoken = 0; // mốc cao nhất đã đọc cho thao tác hiện tại
  return {
    update({ next, distanceM, speedKmh, offRoute }) {
      const k = `${next.at}:${next.type}`;
      if (k !== key) {
        key = k;
        spoken = 0;
      }
      if (offRoute || next.type === 'depart') return null;
      const th = speedKmh !== null && speedKmh >= ANNOUNCE.fastKmh ? ANNOUNCE.fast : ANNOUNCE.city;
      const stage: AnnounceStage | null =
        distanceM <= th.now ? 'now' : distanceM <= th.near ? 'near' : distanceM <= th.far ? 'far' : null;
      if (!stage || ORDER[stage] <= spoken) return null;
      spoken = ORDER[stage];
      return stage;
    },
  };
}
