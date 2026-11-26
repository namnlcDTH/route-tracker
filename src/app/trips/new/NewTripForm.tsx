'use client';

import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import { TripMapLazy } from '@/components/TripMapLazy';
import type { ParsedStop } from '@/lib/types';

interface Row {
  name: string;
  lat: string;
  lng: string;
  dwell: string;
}

const defaultDwell = (i: number, n: number) => (i === 0 || i === n - 1 ? 0 : 15);
const shortName = (name: string) => name.split(',')[0].trim();
const emptyRow = (dwell: number): Row => ({ name: '', lat: '', lng: '', dwell: String(dwell) });

export function NewTripForm() {
  const router = useRouter();
  const [url, setUrl] = useState('');
  const [rows, setRows] = useState<Row[]>([]);
  const [title, setTitle] = useState('');
  const [plannedStart, setPlannedStart] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const parse = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/trips/parse', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(body.message ?? 'Không đọc được link.');
        return;
      }
      const stops = body.stops as ParsedStop[];
      setRows(
        stops.map((s, i) => ({
          name: s.name,
          lat: String(s.lat),
          lng: String(s.lng),
          dwell: String(defaultDwell(i, stops.length)),
        })),
      );
      if (!title) setTitle(`${shortName(stops[0].name)} → ${shortName(stops[stops.length - 1].name)}`);
    } catch {
      setError('Không đọc được link. Kiểm tra kết nối mạng.');
    } finally {
      setBusy(false);
    }
  };

  const update = (i: number, patch: Partial<Row>) =>
    setRows((rs) => rs.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  const remove = (i: number) => setRows((rs) => rs.filter((_, j) => j !== i));
  const add = () => setRows((rs) => [...rs, emptyRow(15)]);
  const manual = () => setRows((rs) => (rs.length ? rs : [emptyRow(0), emptyRow(0)]));

  const mapStops = useMemo(
    () =>
      rows.flatMap((r, i) => {
        const lat = Number.parseFloat(r.lat);
        const lng = Number.parseFloat(r.lng);
        return Number.isFinite(lat) && Number.isFinite(lng) ? [{ seq: i, name: r.name, lat, lng }] : [];
      }),
    [rows],
  );

  const create = async () => {
    setBusy(true);
    setError(null);
    const payload = {
      title: title.trim(),
      sourceUrl: url.trim() || null,
      plannedStartAt: plannedStart ? new Date(plannedStart).toISOString() : null,
      stops: rows.map((r) => ({
        name: r.name.trim(),
        lat: Number.parseFloat(r.lat),
        lng: Number.parseFloat(r.lng),
        plannedDwellMin: Number.parseInt(r.dwell || '0', 10),
      })),
    };
    try {
      const res = await fetch('/api/trips', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(body.message ?? 'Không tạo được chuyến.');
        return;
      }
      router.push(`/trips/${body.id}`);
    } catch {
      setError('Không tạo được chuyến. Kiểm tra kết nối mạng.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex gap-2">
        <label className="flex-1">
          <span className="label">Link Google Maps</span>
          <input value={url} onChange={(e) => setUrl(e.target.value)} className="input w-full" placeholder="https://maps.app.goo.gl/…" />
        </label>
        <button onClick={parse} disabled={busy || !url.trim()} className="btn-primary self-end">
          Đọc link
        </button>
      </div>
      <button onClick={manual} className="text-sm text-blue-700 underline">
        Nhập điểm thủ công
      </button>
      {error && <p className="text-red-700">{error}</p>}

      {rows.length > 0 && (
        <>
          <TripMapLazy geometry={null} stops={mapStops} car={null} />
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-slate-500">
                <th>#</th>
                <th>Tên điểm</th>
                <th>Vĩ độ</th>
                <th>Kinh độ</th>
                <th>Nghỉ (phút)</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={i} data-testid="stop-row">
                  <td>{i + 1}</td>
                  <td>
                    <input aria-label={`Tên điểm ${i + 1}`} value={r.name} onChange={(e) => update(i, { name: e.target.value })} className="input w-full" />
                  </td>
                  <td>
                    <input aria-label={`Vĩ độ ${i + 1}`} value={r.lat} onChange={(e) => update(i, { lat: e.target.value })} className="input w-28" inputMode="decimal" />
                  </td>
                  <td>
                    <input aria-label={`Kinh độ ${i + 1}`} value={r.lng} onChange={(e) => update(i, { lng: e.target.value })} className="input w-28" inputMode="decimal" />
                  </td>
                  <td>
                    <input aria-label={`Nghỉ ${i + 1}`} value={r.dwell} onChange={(e) => update(i, { dwell: e.target.value })} className="input w-16" inputMode="numeric" />
                  </td>
                  <td>
                    <button onClick={() => remove(i)} aria-label={`Xoá điểm ${i + 1}`} className="text-red-700">
                      ✕
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <button onClick={add} className="btn-secondary">
            Thêm điểm
          </button>

          <label className="block">
            <span className="label">Tiêu đề</span>
            <input value={title} onChange={(e) => setTitle(e.target.value)} className="input w-full" />
          </label>
          <label className="block">
            <span className="label">Giờ xuất phát dự kiến (không bắt buộc)</span>
            <input type="datetime-local" value={plannedStart} onChange={(e) => setPlannedStart(e.target.value)} className="input" />
          </label>
          <button onClick={create} disabled={busy || rows.length < 2 || !title.trim()} className="btn-primary">
            {busy ? 'Đang tính đường…' : 'Tạo chuyến'}
          </button>
        </>
      )}
    </div>
  );
}
