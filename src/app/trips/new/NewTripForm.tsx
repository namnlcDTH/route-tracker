'use client';

import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import { PlaceSearch } from '@/components/PlaceSearch';
import { TripMapLazy } from '@/components/TripMapLazy';
import { RouteArt } from '@/components/ui/RouteArt';
import type { Place } from '@/lib/places/types';
import type { LatLng, ParsedStop } from '@/lib/types';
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
const rowPoint = (r: Row): LatLng | null => {
  const lat = Number.parseFloat(r.lat);
  const lng = Number.parseFloat(r.lng);
  return Number.isFinite(lat) && Number.isFinite(lng) ? { lat, lng } : null;
};
const roleLabel = (i: number, n: number) => (i === 0 ? 'Điểm đi' : i === n - 1 ? 'Điểm đến' : `Điểm dừng ${i}`);

export function NewTripForm() {
  const router = useRouter();
  const [url, setUrl] = useState('');
  const [rows, setRows] = useState<Row[]>([]);
  const [title, setTitle] = useState('');
  const [plannedStart, setPlannedStart] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [locating, setLocating] = useState(false);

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
  /** Điểm dừng mới chèn trước điểm đến (điểm cuối giữ nguyên là điểm đến). */
  const add = () => setRows((rs) => (rs.length < 2 ? [...rs, emptyRow(15)] : [...rs.slice(0, -1), emptyRow(15), rs[rs.length - 1]]));
  const move = (i: number, d: -1 | 1) =>
    setRows((rs) => {
      const j = i + d;
      if (j < 0 || j >= rs.length) return rs;
      const next = rs.slice();
      [next[i], next[j]] = [next[j], next[i]];
      return next;
    });
  const manual = () => setRows((rs) => (rs.length ? rs : [emptyRow(0), emptyRow(0)]));

  /** Điền tên + toạ độ; đặt tiêu đề "đi → đến" nếu chưa có. */
  const fill = (i: number, name: string, at: LatLng) => {
    const next = rows.map((r, j) => (j === i ? { ...r, name, lat: at.lat.toFixed(6), lng: at.lng.toFixed(6) } : r));
    setRows(next);
    const first = next[0]?.name.trim();
    const last = next[next.length - 1]?.name.trim();
    if (!title.trim() && next.length >= 2 && first && last) setTitle(`${shortName(first)} → ${shortName(last)}`);
  };
  const pickPlace = (i: number, p: Place) => fill(i, p.name, p);

  const locateMe = (i: number) => {
    if (!('geolocation' in navigator)) {
      setError('Trình duyệt không hỗ trợ lấy vị trí.');
      return;
    }
    setLocating(true);
    setError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        fill(i, 'Vị trí hiện tại', { lat: pos.coords.latitude, lng: pos.coords.longitude });
      },
      () => {
        setLocating(false);
        setError('Không lấy được vị trí. Hãy cho phép truy cập vị trí hoặc tìm theo tên.');
      },
      { enableHighAccuracy: true, timeout: 15_000, maximumAge: 60_000 },
    );
  };

  /** Ưu tiên gợi ý gần điểm liền trước (hoặc điểm gần nhất đã có toạ độ). */
  const nearFor = (i: number): LatLng | null => {
    for (let k = i - 1; k >= 0; k--) {
      const pt = rowPoint(rows[k]);
      if (pt) return pt;
    }
    for (let k = i + 1; k < rows.length; k++) {
      const pt = rowPoint(rows[k]);
      if (pt) return pt;
    }
    return null;
  };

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
          <StepHead n={1} id="step-1" title="Điểm đi và điểm đến" done={hasRows} />
          {!hasRows && (
            <>
              <button onClick={manual} className="btn-primary w-full sm:w-auto">
                Tìm theo tên địa điểm
              </button>
              <p className="muted mt-2 text-sm">Tìm điểm đi, điểm đến rồi thêm các điểm dừng ở giữa.</p>
              <p className="kicker mt-5 mb-2">Hoặc dán link Google Maps</p>
            </>
          )}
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
            <button onClick={parse} disabled={busy || !url.trim()} className="btn-secondary sm:self-end">
              {busy && !hasRows ? 'Đang đọc…' : 'Đọc link'}
            </button>
          </div>
          <p className="muted mt-3 text-sm">
            Trong Google Maps: Chỉ đường → Chia sẻ → Sao chép đường liên kết.
          </p>
          {error && (
            <p role="alert" className="note is-bad mt-3">
              {error}
            </p>
          )}
        </section>

        {hasRows && (
          <section className="card rise" aria-labelledby="step-2">
            <StepHead n={2} id="step-2" title="Lộ trình" aside={`${rows.length} điểm`} />
            <ol className="stopedit">
              {rows.map((r, i) => (
                <li key={i} data-testid="stop-row" className="stopedit-row">
                  <span className={`kmpost ${i === 0 || i === rows.length - 1 ? 'is-end' : ''}`}>{i + 1}</span>
                  <div className="stopedit-fields">
                    <div className="stopedit-role">
                      <span className="label">{roleLabel(i, rows.length)}</span>
                      {i === 0 && (
                        <button
                          type="button"
                          onClick={() => locateMe(0)}
                          disabled={locating}
                          className="textlink text-sm"
                        >
                          <Icon name="locate" size={14} /> {locating ? 'Đang lấy vị trí…' : 'Vị trí của tôi'}
                        </button>
                      )}
                    </div>
                    <PlaceSearch
                      label={`Tên điểm ${i + 1}`}
                      value={r.name}
                      onChange={(name) => update(i, { name })}
                      onPick={(p) => pickPlace(i, p)}
                      near={nearFor(i)}
                      placeholder={
                        i === 0 ? 'Tìm điểm xuất phát' : i === rows.length - 1 ? 'Tìm điểm đến' : 'Tìm điểm dừng'
                      }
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
                  <div className="stopedit-actions">
                    <button
                      onClick={() => move(i, -1)}
                      disabled={i === 0}
                      aria-label={`Đưa điểm ${i + 1} lên`}
                      title="Đưa lên"
                      className="stopedit-del"
                    >
                      <Icon name="chevron-up" />
                    </button>
                    <button
                      onClick={() => move(i, 1)}
                      disabled={i === rows.length - 1}
                      aria-label={`Đưa điểm ${i + 1} xuống`}
                      title="Đưa xuống"
                      className="stopedit-del"
                    >
                      <Icon name="chevron-down" />
                    </button>
                    <button onClick={() => remove(i)} aria-label={`Xoá điểm ${i + 1}`} title="Xoá điểm" className="stopedit-del">
                      <Icon name="x" />
                    </button>
                  </div>
                </li>
              ))}
            </ol>
            <button onClick={add} className="btn-ghost mt-3 w-full">
              <Icon name="plus" /> Thêm điểm dừng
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
            <p className="muted text-sm">Bản đồ các điểm sẽ hiện ở đây khi bạn chọn điểm đi, điểm đến.</p>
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
