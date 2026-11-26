import { afterEach, describe, expect, it, vi } from 'vitest';
import { keepScreenOn } from './wake-lock';

type Listener = () => void;
function fakeDocument() {
  const listeners = new Set<Listener>();
  return {
    visibilityState: 'visible' as DocumentVisibilityState,
    addEventListener: (_: string, l: Listener) => void listeners.add(l),
    removeEventListener: (_: string, l: Listener) => void listeners.delete(l),
    fire: () => listeners.forEach((l) => l()),
  };
}
function sentinel() {
  return { released: false, release: vi.fn(async function (this: { released: boolean }) { this.released = true; }) };
}
const tick = () => new Promise((r) => setTimeout(r, 0));

afterEach(() => vi.unstubAllGlobals());

describe('keepScreenOn', () => {
  it('không hỗ trợ thì báo một lần', () => {
    vi.stubGlobal('navigator', {});
    vi.stubGlobal('document', fakeDocument());
    const onUnsupported = vi.fn();
    keepScreenOn(onUnsupported)();
    expect(onUnsupported).toHaveBeenCalledTimes(1);
  });
  it('huỷ trước khi request xong thì nhả khoá ngay', async () => {
    let resolve!: (s: ReturnType<typeof sentinel>) => void;
    const s = sentinel();
    vi.stubGlobal('navigator', { wakeLock: { request: vi.fn(() => new Promise((r) => (resolve = r))) } });
    vi.stubGlobal('document', fakeDocument());
    const release = keepScreenOn(() => {});
    release();
    resolve(s);
    await tick();
    expect(s.release).toHaveBeenCalledTimes(1);
  });
  it('không xin lại khi khoá đang giữ', async () => {
    const s = sentinel();
    const request = vi.fn(async () => s);
    const doc = fakeDocument();
    vi.stubGlobal('navigator', { wakeLock: { request } });
    vi.stubGlobal('document', doc);
    const release = keepScreenOn(() => {});
    await tick();
    doc.fire();
    await tick();
    expect(request).toHaveBeenCalledTimes(1);
    // khoá bị trình duyệt nhả (ẩn tab) → hiện lại thì xin lại
    s.released = true;
    doc.fire();
    await tick();
    expect(request).toHaveBeenCalledTimes(2);
    release();
  });
  it('bị từ chối nhiều lần chỉ báo một lần', async () => {
    const doc = fakeDocument();
    vi.stubGlobal('navigator', { wakeLock: { request: vi.fn(async () => { throw new Error('NotAllowed'); }) } });
    vi.stubGlobal('document', doc);
    const onUnsupported = vi.fn();
    const release = keepScreenOn(onUnsupported);
    await tick();
    doc.fire();
    await tick();
    doc.fire();
    await tick();
    expect(onUnsupported).toHaveBeenCalledTimes(1);
    release();
  });
});
