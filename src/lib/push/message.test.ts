import { describe, expect, it } from 'vitest';
import { buildMessage, type MessageContext } from './message';

const ctx: MessageContext = {
  tripId: 't1',
  title: 'Về quê',
  stopNames: ['Nhà', 'Trạm FUTA', 'Vĩnh Hảo', 'Gia Lai'],
  url: 'https://app.example/t/TOKEN',
};
// 01:30Z = 08:30 giờ Việt Nam
const AT = '2026-12-01T01:30:00.000Z';

describe('buildMessage', () => {
  it('trường chung', () => {
    const m = buildMessage({ type: 'finish', key: 'finish', at: AT }, ctx);
    expect(m.title).toBe('Về quê');
    expect(m.url).toBe(ctx.url);
    expect(m.tag).toBe('trip-t1');
  });

  it.each([
    [{ type: 'start', key: 'start', at: AT, etaFinalAt: '2026-12-01T09:05:00.000Z' }, 'Đã khởi hành lúc 08:30. Dự kiến đến nơi 16:05.'],
    [{ type: 'start', key: 'start', at: AT, etaFinalAt: null }, 'Đã khởi hành lúc 08:30.'],
    [{ type: 'arrive', key: 'arrive:1', seq: 1, at: AT }, 'Đã đến Trạm FUTA lúc 08:30.'],
    [{ type: 'depart', key: 'depart:1', seq: 1, at: AT, nextSeq: 2 }, 'Đã rời Trạm FUTA lúc 08:30. Điểm tiếp theo: Vĩnh Hảo.'],
    [{ type: 'depart', key: 'depart:2', seq: 2, at: AT, nextSeq: null }, 'Đã rời Vĩnh Hảo lúc 08:30.'],
    [{ type: 'near_final', key: 'near_final', minutes: 25 }, 'Còn khoảng 25 phút nữa đến Gia Lai.'],
    [{ type: 'arrive_final', key: 'arrive_final', at: AT }, 'Đã đến nơi: Gia Lai lúc 08:30.'],
    [{ type: 'finish', key: 'finish', at: AT }, 'Chuyến đi đã kết thúc lúc 08:30.'],
  ] as const)('%o', (event, body) => {
    expect(buildMessage(event, ctx).body).toBe(body);
  });

  it('thiếu tên điểm → "điểm N"', () => {
    expect(buildMessage({ type: 'arrive', key: 'arrive:7', seq: 7, at: AT }, ctx).body).toBe('Đã đến điểm 8 lúc 08:30.');
  });
});
