import { z } from 'zod';

const endpoint = z.string().url().max(2000);

export const subscribeBody = z.object({
  endpoint,
  keys: z.object({ p256dh: z.string().min(1).max(200), auth: z.string().min(1).max(100) }),
});

export const unsubscribeBody = z.object({ endpoint });
