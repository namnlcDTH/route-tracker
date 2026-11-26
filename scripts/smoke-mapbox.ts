import { loadEnvConfig } from '@next/env';
import { EXPECTED_STOPS } from '../src/lib/gmaps-link/__fixtures__/links';
import { MapboxRoutingProvider } from '../src/lib/routing/mapbox';

async function main() {
  loadEnvConfig(process.cwd());
  const token = process.env.MAPBOX_ACCESS_TOKEN;
  if (!token) throw new Error('Thiếu MAPBOX_ACCESS_TOKEN trong .env.local');
  const r = await new MapboxRoutingProvider(token).route(EXPECTED_STOPS);
  console.log({
    coords: r.geometry.length,
    segments: r.segDistanceM.length,
    legEndIndex: r.legEndIndex,
    km: (r.totalDistanceM / 1000).toFixed(1),
    hours: (r.totalDurationS / 3600).toFixed(1),
    segmentsWithMaxspeed: r.segMaxspeedKmh.filter((v) => v !== null).length,
  });
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
