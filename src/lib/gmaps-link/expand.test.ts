import { describe, expect, it, vi } from 'vitest';
import { expandLink, LinkError } from './expand';
import { resolveGoogleMapsLink } from './index';
import { FIXTURE_EXPANDED_URL, FIXTURE_SHORT_URL } from './__fixtures__/links';

const redirect = (location: string) =>
  new Response(null, { status: 302, headers: { location } });

describe('expandLink', () => {
  it('đi theo redirect tới link Google Maps đầy đủ, không gọi mạng thật', async () => {
    const fetchImpl = vi.fn(async () => redirect(FIXTURE_EXPANDED_URL));
    await expect(expandLink(FIXTURE_SHORT_URL, fetchImpl as unknown as typeof fetch)).resolves.toBe(
      new URL(FIXTURE_EXPANDED_URL).toString(),
    );
    expect(fetchImpl).toHaveBeenCalledWith(FIXTURE_SHORT_URL, expect.objectContaining({ redirect: 'manual' }));
  });

  it('hết thời gian chờ → EXPAND_FAILED', async () => {
    const fetchImpl = vi.fn(
      (_url: string, init: RequestInit) =>
        new Promise<Response>((_resolve, reject) => {
          init.signal?.addEventListener('abort', () => reject(new Error('aborted')));
        }),
    );
    await expect(expandLink(FIXTURE_SHORT_URL, fetchImpl as unknown as typeof fetch, 20)).rejects.toEqual(
      new LinkError('EXPAND_FAILED'),
    );
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it('host rút gọn phải là https và không có port', async () => {
    const fetchImpl = vi.fn();
    for (const u of ['http://maps.app.goo.gl/x', 'https://goo.gl:8080/x']) {
      await expect(expandLink(u, fetchImpl as unknown as typeof fetch)).rejects.toEqual(
        new LinkError('NOT_GOOGLE_MAPS'),
      );
    }
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('Location tương đối được giải theo URL hiện tại', async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(redirect('/abc'))
      .mockResolvedValueOnce(redirect(FIXTURE_EXPANDED_URL));
    await expect(expandLink('https://goo.gl/x', fetchImpl as unknown as typeof fetch)).resolves.toBe(
      new URL(FIXTURE_EXPANDED_URL).toString(),
    );
    expect(fetchImpl).toHaveBeenCalledTimes(2);
    expect(fetchImpl.mock.calls[1][0]).toBe('https://goo.gl/abc');
  });

  it('redirect tới host giả mạo hậu tố bị từ chối', async () => {
    const fetchImpl = vi.fn(async () => redirect('https://maps.app.goo.gl.evil.com/'));
    await expect(expandLink(FIXTURE_SHORT_URL, fetchImpl as unknown as typeof fetch)).rejects.toEqual(
      new LinkError('NOT_GOOGLE_MAPS'),
    );
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it('userinfo giả mạo host bị từ chối, không fetch', async () => {
    const fetchImpl = vi.fn();
    await expect(
      expandLink('https://maps.app.goo.gl@evil.com/x', fetchImpl as unknown as typeof fetch),
    ).rejects.toEqual(new LinkError('NOT_GOOGLE_MAPS'));
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('3xx không có Location → EXPAND_FAILED', async () => {
    const fetchImpl = vi.fn(async () => new Response(null, { status: 302 }));
    await expect(expandLink(FIXTURE_SHORT_URL, fetchImpl as unknown as typeof fetch)).rejects.toEqual(
      new LinkError('EXPAND_FAILED'),
    );
  });

  it('link đầy đủ thì trả luôn, không fetch', async () => {
    const fetchImpl = vi.fn();
    await expandLink(FIXTURE_EXPANDED_URL, fetchImpl as unknown as typeof fetch);
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('từ chối host lạ ngay từ đầu', async () => {
    const fetchImpl = vi.fn();
    await expect(expandLink('http://169.254.169.254/latest', fetchImpl as unknown as typeof fetch)).rejects.toEqual(
      new LinkError('NOT_GOOGLE_MAPS'),
    );
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('từ chối redirect sang host lạ mà không fetch host đó', async () => {
    const fetchImpl = vi.fn(async () => redirect('http://127.0.0.1:8080/admin'));
    await expect(expandLink(FIXTURE_SHORT_URL, fetchImpl as unknown as typeof fetch)).rejects.toEqual(
      new LinkError('NOT_GOOGLE_MAPS'),
    );
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it('dừng sau 5 lần redirect', async () => {
    const fetchImpl = vi.fn(async () => redirect('https://goo.gl/loop'));
    await expect(expandLink('https://goo.gl/loop', fetchImpl as unknown as typeof fetch)).rejects.toEqual(
      new LinkError('EXPAND_FAILED'),
    );
    expect(fetchImpl).toHaveBeenCalledTimes(5);
  });

  it('không phải 3xx → EXPAND_FAILED', async () => {
    const fetchImpl = vi.fn(async () => new Response('x', { status: 200 }));
    await expect(expandLink(FIXTURE_SHORT_URL, fetchImpl as unknown as typeof fetch)).rejects.toEqual(
      new LinkError('EXPAND_FAILED'),
    );
  });
});

describe('resolveGoogleMapsLink', () => {
  it('link rút gọn fixture → 6 điểm', async () => {
    const fetchImpl = vi.fn(async () => redirect(FIXTURE_EXPANDED_URL));
    const r = await resolveGoogleMapsLink(FIXTURE_SHORT_URL, fetchImpl as unknown as typeof fetch);
    expect(r.ok && r.stops.length).toBe(6);
  });

  it('lỗi mở rộng được chuyển thành ParseResult', async () => {
    const fetchImpl = vi.fn(async () => {
      throw new Error('network');
    });
    const r = await resolveGoogleMapsLink(FIXTURE_SHORT_URL, fetchImpl as unknown as typeof fetch);
    expect(r).toEqual({ ok: false, error: { code: 'EXPAND_FAILED' } });
  });
});
