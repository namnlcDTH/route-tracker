/** Giữ màn hình sáng. Trả về hàm huỷ. Gọi onUnsupported nếu trình duyệt không hỗ trợ hoặc bị từ chối. */
export function keepScreenOn(onUnsupported: () => void): () => void {
  if (!('wakeLock' in navigator)) {
    onUnsupported();
    return () => {};
  }
  let sentinel: WakeLockSentinel | null = null;
  let active = true;
  const acquire = async () => {
    try {
      sentinel = await navigator.wakeLock.request('screen');
    } catch {
      onUnsupported();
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
    void sentinel?.release();
  };
}
