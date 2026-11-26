export type CheckStatus = 'ok' | 'warn' | 'fail';

export interface CheckResult {
  status: CheckStatus;
  name: string;
  detail: string;
}

export const ICON: Record<CheckStatus, string> = { ok: '✅', warn: '⚠️', fail: '❌' };

export const ok = (name: string, detail = ''): CheckResult => ({ status: 'ok', name, detail });
export const warn = (name: string, detail = ''): CheckResult => ({ status: 'warn', name, detail });
export const fail = (name: string, detail = ''): CheckResult => ({ status: 'fail', name, detail });

export function formatResult(r: CheckResult): string {
  return `${ICON[r.status]}  ${r.name}${r.detail ? ` — ${r.detail}` : ''}`;
}

export type Summary = Record<CheckStatus, number>;

export function summarize(results: CheckResult[]): Summary {
  const s: Summary = { ok: 0, warn: 0, fail: 0 };
  for (const r of results) s[r.status]++;
  return s;
}

export function formatSummary(s: Summary): string {
  return `${s.ok} ${ICON.ok} · ${s.warn} ${ICON.warn} · ${s.fail} ${ICON.fail}`;
}

export function exitCode(results: CheckResult[]): 0 | 1 {
  return results.some((r) => r.status === 'fail') ? 1 : 0;
}
