'use client';

import dynamic from 'next/dynamic';

export const TripMapLazy = dynamic(() => import('./TripMap').then((m) => m.TripMap), {
  ssr: false,
  loading: () => <div className="h-80 w-full animate-pulse rounded bg-slate-200" />,
});
