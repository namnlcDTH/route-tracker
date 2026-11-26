import { describe, expect, it } from 'vitest';
import { exitCode, formatResult, formatSummary, summarize, type CheckResult } from './report';

const ok: CheckResult = { status: 'ok', name: 'A', detail: 'fine' };
const warn: CheckResult = { status: 'warn', name: 'B', detail: 'hmm' };
const fail: CheckResult = { status: 'fail', name: 'C', detail: 'bad' };

describe('formatResult', () => {
  it('prints icon, name and detail', () => {
    expect(formatResult(ok)).toBe('✅  A — fine');
    expect(formatResult(warn)).toBe('⚠️  B — hmm');
    expect(formatResult(fail)).toBe('❌  C — bad');
  });
  it('omits the dash when there is no detail', () => {
    expect(formatResult({ status: 'ok', name: 'A', detail: '' })).toBe('✅  A');
  });
});

describe('summarize / formatSummary / exitCode', () => {
  it('counts each status', () => {
    expect(summarize([ok, ok, warn, fail])).toEqual({ ok: 2, warn: 1, fail: 1 });
    expect(formatSummary(summarize([ok, ok, warn, fail]))).toBe('2 ✅ · 1 ⚠️ · 1 ❌');
  });
  it('exits 1 only when something failed', () => {
    expect(exitCode([ok, warn])).toBe(0);
    expect(exitCode([])).toBe(0);
    expect(exitCode([ok, fail])).toBe(1);
  });
});
