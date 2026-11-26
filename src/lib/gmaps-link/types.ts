import type { ParsedStop } from '@/lib/types';

export type ParseErrorCode =
  | 'NOT_GOOGLE_MAPS'
  | 'EXPAND_FAILED'
  | 'UNSUPPORTED_FORMAT'
  | 'UNRESOLVED_STOPS'
  | 'TOO_FEW_STOPS'
  | 'TOO_MANY_STOPS';

export const MIN_STOPS = 2;
export const MAX_STOPS = 25;

export interface ParseError {
  code: ParseErrorCode;
  /** Tên các điểm không có toạ độ (chỉ với UNRESOLVED_STOPS) */
  stops?: string[];
}

export type ParseResult = { ok: true; stops: ParsedStop[] } | { ok: false; error: ParseError };

export function fail(code: ParseErrorCode, stops?: string[]): ParseResult {
  return { ok: false, error: stops ? { code, stops } : { code } };
}
