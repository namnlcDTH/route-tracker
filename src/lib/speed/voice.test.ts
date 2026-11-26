import { describe, expect, it } from 'vitest';
import { alertText, pickVietnameseVoice } from './voice';

describe('alertText', () => {
  it('câu đọc tiếng Việt', () => {
    expect(alertText({ type: 'overspeed', kmh: 80 })).toBe('Quá tốc độ, giới hạn 80');
    expect(alertText({ type: 'limit', kmh: 60 })).toBe('Giới hạn 60');
  });
});

describe('pickVietnameseVoice', () => {
  it('chọn giọng vi-*, không phân biệt hoa thường', () => {
    const voices = [{ lang: 'en-US' }, { lang: 'VI-vn' }, { lang: 'vi' }];
    expect(pickVietnameseVoice(voices)).toBe(voices[1]);
  });
  it('không có giọng tiếng Việt → null', () => {
    expect(pickVietnameseVoice([{ lang: 'en-US' }])).toBeNull();
  });
});
