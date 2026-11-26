import type { Metadata, Viewport } from 'next';
import { Barlow_Condensed, Be_Vietnam_Pro } from 'next/font/google';
import './globals.css';

// Chữ biển báo đường bộ cho tiêu đề và số liệu; chữ thân thiết kế cho tiếng Việt.
const display = Barlow_Condensed({
  subsets: ['latin', 'vietnamese'],
  weight: ['500', '600', '700'],
  variable: '--font-drive-display',
});
const body = Be_Vietnam_Pro({
  subsets: ['latin', 'vietnamese'],
  weight: ['400', '500', '600'],
  variable: '--font-drive-body',
});

export const metadata: Metadata = {
  title: { default: 'Route Tracker', template: '%s · Route Tracker' },
  description: 'Theo dõi lịch trình lái xe',
};

export const viewport: Viewport = { themeColor: '#0b0e12', colorScheme: 'dark' };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    // Biến font đặt ở <html> để token trong :root (--drv-display) đọc được.
    <html lang="vi" className={`${display.variable} ${body.variable}`}>
      <body className="antialiased">{children}</body>
    </html>
  );
}
