import type { TripStatus } from '@/lib/db/mappers';
import { STATUS_LABELS } from '@/lib/labels';

export function StatusPill({ status }: { status: TripStatus }) {
  return <span className={`pill is-${status}`}>{STATUS_LABELS[status]}</span>;
}
