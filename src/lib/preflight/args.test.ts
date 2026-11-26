import { describe, expect, it } from 'vitest';
import { parseArgs } from './args';

describe('parseArgs', () => {
  it('returns empty options with no args', () => {
    expect(parseArgs([])).toEqual({});
  });
  it('parses space- and =-separated values', () => {
    expect(parseArgs(['--env-file', '.env.production.local', '--app-url=https://x.vn', '--target', 'local'])).toEqual({
      envFile: '.env.production.local',
      appUrl: 'https://x.vn',
      target: 'local',
    });
  });
  it('strips a trailing slash from the app URL', () => {
    expect(parseArgs(['--app-url', 'https://x.vn/'])).toEqual({ appUrl: 'https://x.vn' });
  });
  it('rejects an unknown target', () => {
    expect(() => parseArgs(['--target', 'staging'])).toThrow(/local\|production/);
  });
  it('rejects a flag without value', () => {
    expect(() => parseArgs(['--env-file'])).toThrow(/--env-file/);
  });
  it('rejects unknown flags', () => {
    expect(() => parseArgs(['--nope'])).toThrow(/--nope/);
  });
  it('recognises --help', () => {
    expect(parseArgs(['-h'])).toEqual({ help: true });
  });
});
