import { hhmm } from './format';
import type { ViewerSnapshot, ViewerStop } from './snapshot';

export function stopStatusText(stop: ViewerStop, snap: ViewerSnapshot): string {
  if (snap.status === 'planned') return 'Chưa khởi hành';
  const p = snap.progress;
  if (snap.status === 'active' && p?.currentStopSeq === stop.seq && stop.arrivedAt) {
    return `Đang nghỉ từ ${hhmm(stop.arrivedAt)}`;
  }
  if (stop.arrivedAt && stop.departedAt) return `Đã qua lúc ${hhmm(stop.arrivedAt)}`;
  if (stop.arrivedAt) return `Đã đến lúc ${hhmm(stop.arrivedAt)}`;
  if (stop.departedAt) return `Đã qua lúc ${hhmm(stop.departedAt)}`;
  if (stop.etaAt) return `Dự kiến ${hhmm(stop.etaAt)}`;
  if (snap.status === 'finished' || p?.nextStopSeq === null || (p && p.nextStopSeq! > stop.seq)) {
    return 'Đã bỏ qua';
  }
  return '—';
}
