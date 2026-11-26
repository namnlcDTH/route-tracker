import { getTripByToken } from '@/lib/db/trips';
import { notFound } from '@/lib/http';

export async function GET(_req: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const trip = await getTripByToken(token);
  if (!trip) return notFound();
  const manifest = {
    name: trip.title,
    short_name: trip.title.slice(0, 12),
    lang: 'vi',
    start_url: `/t/${token}`,
    scope: `/t/${token}`,
    display: 'standalone',
    background_color: '#ffffff',
    theme_color: '#dc2626',
    icons: [
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
    ],
  };
  return new Response(JSON.stringify(manifest), {
    headers: { 'Content-Type': 'application/manifest+json', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' },
  });
}
