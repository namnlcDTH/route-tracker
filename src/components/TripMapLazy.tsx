'use client';

import dynamic from 'next/dynamic';

export const TripMapLazy = dynamic(() => import('./TripMap').then((m) => m.TripMap), {
  ssr: false,
  loading: () => <div className="map-skeleton" />,
});
