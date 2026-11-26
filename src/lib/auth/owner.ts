export function parseOwnerEmails(raw: string = process.env.OWNER_EMAILS ?? ''): Set<string> {
  return new Set(
    raw
      .split(',')
      .map((e) => e.trim().toLowerCase())
      .filter(Boolean),
  );
}

export function isOwnerEmail(email: string | null | undefined, raw?: string): boolean {
  if (!email) return false;
  return parseOwnerEmails(raw).has(email.trim().toLowerCase());
}
