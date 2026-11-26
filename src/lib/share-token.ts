const TOKEN_RE = /^[A-Za-z0-9_-]{22}$/;

export function newShareToken(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Buffer.from(bytes).toString('base64url');
}

export function isShareToken(value: string): boolean {
  return TOKEN_RE.test(value);
}
