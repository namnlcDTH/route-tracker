import { afterEach, describe, expect, it, vi } from 'vitest';
import { FakeRoutingProvider } from './fake';
import { MapboxRoutingProvider } from './mapbox';
import { getRoutingProvider } from './provider';

afterEach(() => vi.unstubAllEnvs());

describe('getRoutingProvider', () => {
  it('fake trong môi trường test → FakeRoutingProvider', () => {
    vi.stubEnv('ROUTING_PROVIDER', 'fake');
    expect(getRoutingProvider()).toBeInstanceOf(FakeRoutingProvider);
  });

  it('không fake, có token → MapboxRoutingProvider', () => {
    vi.stubEnv('ROUTING_PROVIDER', '');
    vi.stubEnv('MAPBOX_ACCESS_TOKEN', 'tok');
    expect(getRoutingProvider()).toBeInstanceOf(MapboxRoutingProvider);
  });

  it('không fake, thiếu token → throw', () => {
    vi.stubEnv('ROUTING_PROVIDER', '');
    vi.stubEnv('MAPBOX_ACCESS_TOKEN', '');
    expect(() => getRoutingProvider()).toThrow('MAPBOX_ACCESS_TOKEN');
  });

  it('fake + production → throw', () => {
    vi.stubEnv('ROUTING_PROVIDER', 'fake');
    vi.stubEnv('NODE_ENV', 'production');
    expect(() => getRoutingProvider()).toThrow('production');
  });
});
