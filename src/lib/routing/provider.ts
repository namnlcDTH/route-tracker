import { FakeRoutingProvider } from './fake';
import { MapboxRoutingProvider } from './mapbox';
import type { RoutingProvider } from './types';

export function getRoutingProvider(): RoutingProvider {
  if (process.env.ROUTING_PROVIDER === 'fake') {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('ROUTING_PROVIDER=fake không được dùng ở production');
    }
    return new FakeRoutingProvider();
  }
  const token = process.env.MAPBOX_ACCESS_TOKEN;
  if (!token) throw new Error('Thiếu biến môi trường MAPBOX_ACCESS_TOKEN');
  return new MapboxRoutingProvider(token);
}
