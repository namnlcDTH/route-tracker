import { expandLink, LinkError } from './expand';
import { parseExpandedUrl } from './parse';
import { fail, type ParseErrorCode, type ParseResult } from './types';

export type { ParseResult, ParseError, ParseErrorCode } from './types';

export async function resolveGoogleMapsLink(input: string, fetchImpl: typeof fetch = fetch): Promise<ParseResult> {
  try {
    const expanded = await expandLink(input, fetchImpl);
    return parseExpandedUrl(expanded);
  } catch (e) {
    if (e instanceof LinkError) return fail(e.code);
    throw e;
  }
}

export const PARSE_ERROR_MESSAGES: Record<ParseErrorCode, string> = {
  NOT_GOOGLE_MAPS: 'Đây không phải link chỉ đường Google Maps.',
  EXPAND_FAILED: 'Không mở được link rút gọn. Hãy thử dán link đầy đủ hoặc nhập điểm thủ công.',
  UNSUPPORTED_FORMAT: 'Không đọc được link này. Hãy nhập điểm thủ công.',
  UNRESOLVED_STOPS: 'Một số điểm không có toạ độ, hãy nhập toạ độ thủ công:',
  TOO_FEW_STOPS: 'Lộ trình cần ít nhất 2 điểm.',
  TOO_MANY_STOPS: 'Lộ trình tối đa 25 điểm.',
};
