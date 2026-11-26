import { hhmm } from '@/lib/viewer/format';
import type { TripEvent } from './events';

export interface MessageContext {
  tripId: string;
  title: string;
  stopNames: string[];
  /** link người thân, mở khi bấm thông báo */
  url: string;
}

export interface PushMessage {
  title: string;
  body: string;
  url: string;
  tag: string;
}

export function buildMessage(e: TripEvent, c: MessageContext): PushMessage {
  const name = (seq: number) => c.stopNames[seq] ?? `điểm ${seq + 1}`;
  const finalName = name(c.stopNames.length - 1);
  let body: string;
  switch (e.type) {
    case 'start':
      body = `Đã khởi hành lúc ${hhmm(e.at)}.${e.etaFinalAt ? ` Dự kiến đến nơi ${hhmm(e.etaFinalAt)}.` : ''}`;
      break;
    case 'arrive':
      body = `Đã đến ${name(e.seq)} lúc ${hhmm(e.at)}.`;
      break;
    case 'depart':
      body = `Đã rời ${name(e.seq)} lúc ${hhmm(e.at)}.${e.nextSeq !== null ? ` Điểm tiếp theo: ${name(e.nextSeq)}.` : ''}`;
      break;
    case 'near_final':
      body = `Còn khoảng ${e.minutes} phút nữa đến ${finalName}.`;
      break;
    case 'arrive_final':
      body = `Đã đến nơi: ${finalName} lúc ${hhmm(e.at)}.`;
      break;
    case 'finish':
      body = `Chuyến đi đã kết thúc lúc ${hhmm(e.at)}.`;
      break;
  }
  return { title: c.title, body, url: c.url, tag: `trip-${c.tripId}` };
}
