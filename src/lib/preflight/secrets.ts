/** Che giá trị bí mật: 6 ký tự đầu + độ dài (giá trị ngắn bị che hoàn toàn). */
export function maskSecret(value: string): string {
  if (!value) return '(rỗng)';
  if (value.length < 12) return `*** (${value.length} ký tự)`;
  return `${value.slice(0, 6)}… (${value.length} ký tự)`;
}

export function maskEmail(email: string): string {
  const at = email.indexOf('@');
  if (at === -1) return `${email.slice(0, 2)}***`;
  return `${email.slice(0, Math.min(2, at))}***${email.slice(at)}`;
}

/** Thay mọi lần xuất hiện của các giá trị bí mật trong `text` bằng bản đã che. */
export function redact(text: string, secrets: (string | undefined)[]): string {
  let out = text;
  for (const s of secrets) {
    if (!s || s.length < 8) continue;
    out = out.split(s).join(maskSecret(s));
  }
  return out;
}

/** Giải mã payload JWT (base64url) — KHÔNG xác minh chữ ký. */
export function decodeJwtPayload(token: string): Record<string, unknown> | null {
  const parts = token.split('.');
  if (parts.length !== 3 || !parts[1]) return null;
  try {
    const json: unknown = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
    return typeof json === 'object' && json !== null && !Array.isArray(json) ? (json as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

/** `https://<ref>.supabase.co` → `<ref>`; null nếu không xác định được. */
export function projectRefFromUrl(url: string): string | null {
  try {
    const m = /^([a-z0-9-]+)\.supabase\.(co|in)$/i.exec(new URL(url).hostname);
    return m ? m[1].toLowerCase() : null;
  } catch {
    return null;
  }
}

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]', '::1', '0.0.0.0']);

export function isLocalUrl(url: string | undefined): boolean {
  if (!url) return false;
  try {
    const host = new URL(url).hostname.toLowerCase();
    return LOCAL_HOSTS.has(host) || host.endsWith('.localhost');
  } catch {
    return false;
  }
}
