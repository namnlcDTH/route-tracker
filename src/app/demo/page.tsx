import type { Metadata } from 'next';
import { SimConsole } from '@/app/trips/[id]/drive/SimConsole';
import demoRoute from '@/lib/demo/route.json';
import type { SpeedRoute } from '@/lib/speed/zones';

export const metadata: Metadata = {
  title: 'Demo dẫn đường',
  robots: { index: false, follow: false },
};

/** Trang demo công khai: tự chạy mô phỏng dẫn đường trên một tuyến ngắn ở Quận 1, không cần đăng nhập. */
export default function DemoPage() {
  return (
    <SimConsole
      backHref="/"
      title="Demo: vòng Quận 1 (3,1 km)"
      route={demoRoute as SpeedRoute}
      autoStart
      initialKmh={40}
    />
  );
}
