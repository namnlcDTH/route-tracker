import { z } from 'zod';

const lat = z.number().min(-90).max(90);
const lng = z.number().min(-180).max(180);

export const parseLinkBody = z.object({ url: z.string().trim().min(1).max(4000) });

export const stopInput = z.object({
  name: z.string().trim().min(1).max(200),
  lat,
  lng,
  plannedDwellMin: z.number().int().min(0).max(24 * 60),
});

export const createTripBody = z.object({
  title: z.string().trim().min(1).max(200),
  sourceUrl: z.string().trim().max(4000).nullable().optional(),
  plannedStartAt: z.string().datetime({ offset: true }).nullable().optional(),
  stops: z.array(stopInput).min(2).max(25),
});
export type CreateTripInput = z.infer<typeof createTripBody>;

export const positionInput = z.object({
  lat,
  lng,
  speedMps: z.number().min(0).max(100).nullable(),
  heading: z.number().min(0).max(360).nullable(),
  accuracyM: z.number().min(0).nullable(),
  recordedAt: z.string().datetime({ offset: true }),
});

export const placesQuery = z.object({
  q: z.string().trim().min(2).max(120),
  lat: z.coerce.number().min(-90).max(90).optional(),
  lng: z.coerce.number().min(-180).max(180).optional(),
});

export const positionsBody = z.object({ positions: z.array(positionInput).min(1).max(50) });
