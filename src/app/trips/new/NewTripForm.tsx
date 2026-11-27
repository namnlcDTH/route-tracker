'use client';

import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import { TripMapLazy } from '@/components/TripMapLazy';
import { RouteArt } from '@/components/ui/RouteArt';
import type { ParsedStop } from '@/lib/types';
import { Icon } from '@/components/ui/Icon';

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

  const hasRows = rows.length > 0;

  return (
    <div className="planner">
      <div className="planner-steps">
        <section className="card rise rise-2" aria-labelledby="step-1">
          <StepHead n={1} id="step-1" title="Dán link lịch trình" done={hasRows} />
          <div className="flex flex-col gap-2 sm:flex-row">
            <label className="flex-1">
              <span className="label">Link Google Maps</span>
              <input
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                className="input w-full"
                placeholder="https://maps.app.goo.gl/…"
                inputMode="url"
              />
            </label>
            <button onClick={parse} disabled={busy || !url.trim()} className="btn-primary sm:self-end">
              {busy && !hasRows ? 'Đang đọc…' : 'Đọc link'}
            </button>
          </div>
          <p className="muted mt-3 text-sm">
            Trong Google Maps: Chỉ đường → Chia sẻ → Sao chép đường liên kết.
          </p>
          {!hasRows && (
            <button onClick={manual} className="textlink mt-2 text-sm">
              Nhập điểm thủ công
            </button>
          )}
          {error && (
            <p role="alert" className="note is-bad mt-3">
              {error}
            </p>
          )}
        </section>

        {hasRows && (
          <section className="card rise" aria-labelledby="step-2">
            <StepHead n={2} id="step-2" title="Kiểm tra điểm dừng" aside={`${rows.length} điểm`} />
            <ol className="stopedit">
              {rows.map((r, i) => (
                <li key={i} data-testid="stop-row" className="stopedit-row">
                  <span className={`kmpost ${i === 0 || i === rows.length - 1 ? 'is-end' : ''}`}>{i + 1}</span>
                  <div className="stopedit-fields">
                    <input
                      aria-label={`Tên điểm ${i + 1}`}
                      value={r.name}
                      onChange={(e) => update(i, { name: e.target.value })}
                      className="input w-full"
                      placeholder={i === 0 ? 'Điểm xuất phát' : i === rows.length - 1 ? 'Điểm đến' : 'Điểm dừng'}
                    />
                    <div className="stopedit-grid">
                      <label>
                        <span className="label">Vĩ độ</span>
                        <input
                          aria-label={`Vĩ độ ${i + 1}`}
                          value={r.lat}
                          onChange={(e) => update(i, { lat: e.target.value })}
                          className="input num w-full"
                          inputMode="decimal"
                        />
                      </label>
                      <label>
                        <span className="label">Kinh độ</span>
                        <input
                          aria-label={`Kinh độ ${i + 1}`}
                          value={r.lng}
                          onChange={(e) => update(i, { lng: e.target.value })}
                          className="input num w-full"
                          inputMode="decimal"
                        />
                      </label>
                      <label>
                        <span className="label">Nghỉ (phút)</span>
                        <input
                          aria-label={`Nghỉ ${i + 1}`}
                          value={r.dwell}
                          onChange={(e) => update(i, { dwell: e.target.value })}
                          className="input num w-full"
                          inputMode="numeric"
                        />
                      </label>
                    </div>
                  </div>
                  <button onClick={() => remove(i)} aria-label={`Xoá điểm ${i + 1}`} title="Xoá điểm" className="stopedit-del">
                    <Icon name="x" />
                  </button>
                </li>
              ))}
            </ol>
            <button onClick={add} className="btn-ghost mt-3 w-full">
              Thêm điểm
            </button>
          </section>
        )}

        {hasRows && (
          <section className="card rise" aria-labelledby="step-3">
            <StepHead n={3} id="step-3" title="Đặt tên và khởi hành" />
            <div className="grid gap-4">
              <label className="block">
                <span className="label">Tiêu đề</span>
                <input value={title} onChange={(e) => setTitle(e.target.value)} className="input w-full" />
              </label>
              <label className="block">
                <span className="label">Giờ xuất phát dự kiến (không bắt buộc)</span>
                <input
                  type="datetime-local"
                  value={plannedStart}
                  onChange={(e) => setPlannedStart(e.target.value)}
                  className="input w-full sm:w-auto"
                />
              </label>
              <button
                onClick={create}
                disabled={busy || rows.length < 2 || !title.trim()}
                className="btn-primary w-full sm:w-auto sm:justify-self-start"
              >
                {busy ? 'Đang tính đường…' : 'Tạo chuyến'}
              </button>
            </div>
          </section>
        )}
      </div>

      <aside className="planner-map rise rise-3">
        {hasRows ? (
          <div className="mapframe planner-mapframe">
            <TripMapLazy geometry={null} stops={mapStops} car={null} className="h-full w-full" />
          </div>
        ) : (
          <div className="planner-placeholder">
            <RouteArt />
            <p className="muted text-sm">Bản đồ các điểm dừng sẽ hiện ở đây sau khi đọc link.</p>
          </div>
        )}
      </aside>
    </div>
  );
}

function StepHead({ n, id, title, done, aside }: { n: number; id: string; title: string; done?: boolean; aside?: string }) {
  return (
    <div className="step-head">
      <span className={`step-num num ${done ? 'is-done' : ''}`} aria-hidden="true">
        {String(n).padStart(2, '0')}
      </span>
      <h2 id={id} className="display text-2xl">
        {title}
      </h2>
      {aside && <span className="kicker ml-auto">{aside}</span>}
    </div>
  );
}
