'use client';

import { useEffect, useId, useRef, useState } from 'react';
import type { Place } from '@/lib/places/types';
import type { LatLng } from '@/lib/types';

const DEBOUNCE_MS = 300;
const MIN_CHARS = 2;

type Status = 'idle' | 'loading' | 'done' | 'error';

/**
 * Ô nhập tên điểm kiêm tìm địa điểm: gõ ≥2 ký tự hiện gợi ý, chọn một gợi ý thì điền tên + toạ độ.
 * Vẫn gõ tên tự do được (khi đã có toạ độ hoặc nhập toạ độ tay).
 */
export function PlaceSearch({
  value,
  onChange,
  onPick,
  near,
  label,
  placeholder,
}: {
  value: string;
  onChange: (text: string) => void;
  onPick: (place: Place) => void;
  near?: LatLng | null;
  label: string;
  placeholder?: string;
}) {
  const listId = useId();
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState<Status>('idle');
  const [results, setResults] = useState<Place[]>([]);
  const [active, setActive] = useState(-1);
  /** Chỉ tìm khi người dùng gõ, không tìm khi giá trị đổi do chọn gợi ý hoặc đọc link. */
  const [query, setQuery] = useState<string | null>(null);
  const nearRef = useRef(near);
  nearRef.current = near;

  useEffect(() => {
    if (query === null) return;
    const q = query.trim();
    if (q.length < MIN_CHARS) {
      setResults([]);
      setStatus('idle');
      return;
    }
    const ctrl = new AbortController();
    const t = setTimeout(async () => {
      setStatus('loading');
      const qs = new URLSearchParams({ q });
      const n = nearRef.current;
      if (n) {
        qs.set('lat', n.lat.toFixed(5));
        qs.set('lng', n.lng.toFixed(5));
      }
      try {
        const res = await fetch(`/api/places?${qs}`, { signal: ctrl.signal });
        if (!res.ok) throw new Error(String(res.status));
        const body = (await res.json()) as { places: Place[] };
        setResults(body.places);
        setActive(body.places.length ? 0 : -1);
        setStatus('done');
      } catch {
        if (!ctrl.signal.aborted) setStatus('error');
      }
    }, DEBOUNCE_MS);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [query]);

  const pick = (p: Place) => {
    onPick(p);
    setQuery(null);
    setOpen(false);
    setResults([]);
    setStatus('idle');
  };

  const showList = open && query !== null && query.trim().length >= MIN_CHARS && status !== 'idle';

  return (
    <div className="placesearch">
      <input
        role="combobox"
        aria-label={label}
        aria-autocomplete="list"
        aria-expanded={showList}
        aria-controls={listId}
        aria-activedescendant={showList && active >= 0 ? `${listId}-${active}` : undefined}
        value={value}
        placeholder={placeholder}
        autoComplete="off"
        className="input w-full"
        onChange={(e) => {
          onChange(e.target.value);
          setQuery(e.target.value);
          setOpen(true);
        }}
        onFocus={() => query !== null && setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={(e) => {
          if (!showList) return;
          if (e.key === 'ArrowDown') {
            e.preventDefault();
            setActive((a) => Math.min(results.length - 1, a + 1));
          } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            setActive((a) => Math.max(0, a - 1));
          } else if (e.key === 'Enter' && active >= 0 && results[active]) {
            e.preventDefault();
            pick(results[active]);
          } else if (e.key === 'Escape') {
            setOpen(false);
          }
        }}
      />
      {showList && (
        <ul id={listId} role="listbox" aria-label={`Gợi ý cho ${label}`} className="placesearch-list">
          {status === 'loading' && results.length === 0 && <li className="placesearch-note">Đang tìm…</li>}
          {status === 'error' && <li className="placesearch-note">Không tìm được, thử lại sau.</li>}
          {status === 'done' && results.length === 0 && <li className="placesearch-note">Không thấy địa điểm nào.</li>}
          {results.map((p, i) => (
            <li
              key={p.id}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={i === active}
              className={`placesearch-opt ${i === active ? 'is-active' : ''}`}
              // mousedown để chọn trước khi input mất focus và đóng danh sách
              onMouseDown={(e) => {
                e.preventDefault();
                pick(p);
              }}
              onMouseEnter={() => setActive(i)}
            >
              <span className="placesearch-name">{p.name}</span>
              {p.address && <span className="placesearch-addr">{p.address}</span>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
