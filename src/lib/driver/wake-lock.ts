/** Giữ màn hình sáng. Trả về hàm huỷ. Gọi onUnsupported (tối đa một lần) nếu trình duyệt không hỗ trợ hoặc bị từ chối. */
export function keepScreenOn(onUnsupported: () => void): () => void {
  let warned = false;
  const warn = () => {
    if (warned) return;
    warned = true;
    onUnsupported();
  };
  if (!('wakeLock' in navigator)) {
    warn();
    return () => {};
  }
  let sentinel: WakeLockSentinel | null = null;
  let requesting = false;
  let active = true;
  const acquire = async () => {
    if (requesting || (sentinel && !sentinel.released)) return;
    requesting = true;
    try {
      const s = await navigator.wakeLock.request('screen');
      if (!active) {
        void s.release().catch(() => undefined);
        return;
      }
      sentinel = s;
    } catch {
      if (active) warn();
    } finally {
      requesting = false;
    }
  };
  const onVisible = () => {
    if (active && document.visibilityState === 'visible') void acquire();
  };
  void acquire();
  document.addEventListener('visibilitychange', onVisible);
  return () => {
    active = false;
    document.removeEventListener('visibilitychange', onVisible);
    void sentinel?.release().catch(() => undefined);
    sentinel = null;
  };
}
