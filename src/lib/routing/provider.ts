import { FakeRoutingProvider } from './fake';
import { MapboxRoutingProvider } from './mapbox';
import type { RoutingProvider } from './types';

export function getRoutingProvider(): RoutingProvider {
  if (process.env.ROUTING_PROVIDER === 'fake') return new FakeRoutingProvider();
  const token = process.env.MAPBOX_ACCESS_TOKEN;
  if (!token) throw new Error('Thiếu biến môi trường MAPBOX_ACCESS_TOKEN');
  return new MapboxRoutingProvider(token);
}
