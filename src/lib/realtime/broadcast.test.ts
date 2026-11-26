import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ViewerSnapshot } from '@/lib/viewer/snapshot';

const snapshot = { status: 'in_progress' } as unknown as ViewerSnapshot;

async function load() {
  vi.resetModules();
  return (await import('./broadcast')).broadcastSnapshot;
}

describe('broadcastSnapshot', () => {
  beforeEach(() => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'http://sb.test');
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'svc');
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('POST đúng URL, header và body', async () => {
    const fetchMock = vi.fn(async () => new Response(null, { status: 202 }));
    vi.stubGlobal('fetch', fetchMock);
    const broadcastSnapshot = await load();
    await broadcastSnapshot('TOKEN', snapshot);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('http://sb.test/realtime/v1/api/broadcast');
    expect(init.method).toBe('POST');
    expect(init.headers).toMatchObject({ apikey: 'svc', Authorization: 'Bearer svc' });
    expect(init.signal).toBeInstanceOf(AbortSignal);
    expect(JSON.parse(init.body as string)).toEqual({
      messages: [{ topic: 'trip:TOKEN', event: 'snapshot', payload: snapshot, private: false }],
    });
  });

  it('fetch bị từ chối thì không ném lỗi', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('net'); }));
    const broadcastSnapshot = await load();
    await expect(broadcastSnapshot('TOKEN', snapshot)).resolves.toBeUndefined();
  });

  it('phản hồi 500 thì không ném lỗi', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('x'.repeat(500), { status: 500 })));
    const broadcastSnapshot = await load();
    await expect(broadcastSnapshot('TOKEN', snapshot)).resolves.toBeUndefined();
  });

  it('thiếu service key thì không ném lỗi và không gọi fetch', async () => {
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', '');
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const broadcastSnapshot = await load();
    await expect(broadcastSnapshot('TOKEN', snapshot)).resolves.toBeUndefined();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
