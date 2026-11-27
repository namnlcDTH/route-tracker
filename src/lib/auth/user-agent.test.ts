import { describe, expect, it } from 'vitest';
import { describeUserAgent } from './user-agent';

const UA = {
  chromeWin:
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  edgeWin:
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0',
  safariIphone:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1',
  chromeIphone:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0 Mobile/15E148 Safari/604.1',
  chromeAndroid:
    'Mozilla/5.0 (Linux; Android 14; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
  samsungTablet:
    'Mozilla/5.0 (Linux; Android 13; SM-X710) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/25.0 Chrome/121.0.0.0 Safari/537.36',
  safariMac:
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_6) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15',
  firefoxLinux: 'Mozilla/5.0 (X11; Linux x86_64; rv:133.0) Gecko/20100101 Firefox/133.0',
};

describe('describeUserAgent', () => {
  it.each([
    [UA.chromeWin, 'Chrome trên Windows', 'desktop'],
    [UA.edgeWin, 'Edge trên Windows', 'desktop'],
    [UA.safariIphone, 'Safari trên iPhone', 'phone'],
    [UA.chromeIphone, 'Chrome trên iPhone', 'phone'],
    [UA.chromeAndroid, 'Chrome trên Android', 'phone'],
    [UA.samsungTablet, 'Samsung Internet trên Android', 'tablet'],
    [UA.safariMac, 'Safari trên macOS', 'desktop'],
    [UA.firefoxLinux, 'Firefox trên Linux', 'desktop'],
  ])('%s', (ua, label, kind) => {
    expect(describeUserAgent(ua)).toEqual({ label, kind });
  });

  it('không có User-Agent', () => {
    expect(describeUserAgent(null)).toEqual({ label: 'Thiết bị không rõ', kind: 'unknown' });
    expect(describeUserAgent('curl/8.0')).toEqual({ label: 'Thiết bị không rõ', kind: 'unknown' });
  });
});
