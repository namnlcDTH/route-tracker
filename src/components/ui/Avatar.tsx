/** Ảnh đại diện Google; không có ảnh thì hiện chữ cái đầu trên nền hổ phách. */
export function Avatar({ name, email, url, size = 36 }: { name: string | null; email: string; url: string | null; size?: number }) {
  const initial = (name ?? email).trim().charAt(0).toUpperCase() || '?';
  return url ? (
    // Ảnh Google (lh3.googleusercontent.com): không gửi referrer, nếu không Google có thể chặn ảnh.
    // eslint-disable-next-line @next/next/no-img-element
    <img src={url} alt="" width={size} height={size} referrerPolicy="no-referrer" className="avatar" />
  ) : (
    <span className="avatar is-initial" style={{ width: size, height: size, fontSize: size * 0.45 }} aria-hidden="true">
      {initial}
    </span>
  );
}
