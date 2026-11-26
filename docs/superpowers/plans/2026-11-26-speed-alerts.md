# Speed Alerts (GĐ2) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Trang tài xế hiển thị biển giới hạn tốc độ của đoạn đường đang chạy, cảnh báo giọng nói tiếng Việt khi vượt tốc độ, và có chế độ mô phỏng `?sim=1`.

**Architecture:** Server phân loại đường từ `steps` của Mapbox (`segRoadClass`), trang `/drive` tính `SpeedRoute` (geometry + vùng tốc độ) và gửi xuống client một lần. Trên điện thoại, các module thuần trong `src/lib/speed/` tra giới hạn, ước lượng tốc độ và chạy máy trạng thái cảnh báo; hook `useSpeedAlerts` nối chúng với GPS thật hoặc bộ mô phỏng.

**Tech Stack:** Next.js 15 (App Router), TypeScript, Vitest, Playwright, Web Speech API, WebAudio.

**Spec:** `docs/superpowers/specs/2026-11-26-speed-alerts-design.md`

**Worktree:** `C:\Routing\Routing-speed-alerts` (nhánh `feat/speed-alerts`). Mọi lệnh chạy trong thư mục này. **Không** sửa gì trong `C:\Routing\Routing` (phiên khác đang làm GĐ1 ở đó).

---

## File Structure

| File | Trạng thái | Trách nhiệm |
|---|---|---|
| `src/lib/routing/types.ts` | sửa | thêm `RoadClass`, `RouteResult.segRoadClass?` |
| `src/lib/routing/road-class.ts` | mới | đọc `steps` Mapbox → loại đường từng đoạn |
| `src/lib/routing/road-class.test.ts` | mới | |
| `src/lib/routing/__fixtures__/mapbox-3stops-steps.json` | mới | fixture có steps |
| `src/lib/routing/mapbox.ts` | sửa | `steps=true`, gán `segRoadClass` |
| `src/lib/routing/mapbox-steps.test.ts` | mới | test tích hợp steps (không sửa `mapbox.test.ts`) |
| `src/lib/routing/fake.ts` (+ `fake.test.ts`) | sửa | dữ liệu tốc độ cho E2E |
| `src/lib/speed/zones.ts` (+test) | mới | giới hạn từng đoạn, gộp vùng, `SpeedRoute` |
| `src/lib/speed/lookup.ts` (+test) | mới | tra giới hạn theo vị trí |
| `src/lib/speed/speed-source.ts` (+test) | mới | ước lượng tốc độ |
| `src/lib/speed/alert-machine.ts` (+test) | mới | quy tắc cảnh báo |
| `src/lib/speed/voice.ts` (+test) | mới | câu đọc, giọng nói / bíp |
| `src/lib/speed/simulator.ts` (+test) | mới | nội suy vị trí theo quãng đường |
| `src/components/SpeedPanel.tsx` | mới | giao diện tốc độ + biển |
| `src/app/trips/[id]/drive/useSpeedAlerts.ts` | mới | hook ghép module + GPS |
| `src/app/trips/[id]/drive/SpeedAlerts.tsx` | mới | panel dùng GPS thật |
| `src/app/trips/[id]/drive/SimConsole.tsx` | mới | trang mô phỏng |
| `src/app/trips/[id]/drive/page.tsx` | sửa | tính `SpeedRoute`, nhánh `sim` |
| `src/app/trips/[id]/drive/DriverConsole.tsx` | sửa | thay khối số tốc độ bằng `<SpeedAlerts>` |
| `e2e/speed-sim.spec.ts` | mới | E2E mô phỏng |

---

### Task 0: Chuẩn bị worktree

- [ ] **Step 1: Cài dependencies và env**

```bash
cd /c/Routing/Routing-speed-alerts
npm ci
cp ../Routing/.env.local .env.local   # file gitignored, chỉ copy cục bộ
```

- [ ] **Step 2: Kiểm tra nền xanh**

Run: `npm test && npm run typecheck`
Expected: toàn bộ test PASS, typecheck không lỗi.

---

### Task 1: `RoadClass` và đọc `steps` của Mapbox

**Files:**
- Modify: `src/lib/routing/types.ts`
- Create: `src/lib/routing/road-class.ts`, `src/lib/routing/road-class.test.ts`, `src/lib/routing/__fixtures__/mapbox-3stops-steps.json`

- [ ] **Step 1: Thêm kiểu vào `src/lib/routing/types.ts`**

Thêm trước `export interface RouteResult`:

```ts
export type RoadClass = 'motorway' | 'trunk' | 'primary' | 'secondary' | 'other';
```

Thêm trường cuối cùng trong `RouteResult` (sau `totalDurationS`):

```ts
  /** loại đường từng đoạn (GĐ2); thiếu ở chuyến tạo trước GĐ2 */
  segRoadClass?: (RoadClass | null)[];
```

- [ ] **Step 2: Tạo fixture `src/lib/routing/__fixtures__/mapbox-3stops-steps.json`**

```json
{
  "code": "Ok",
  "routes": [
    {
      "distance": 3285.3,
      "duration": 175,
      "geometry": {
        "type": "LineString",
        "coordinates": [[106.0, 10.0], [106.01, 10.0], [106.02, 10.0], [106.03, 10.0]]
      },
      "legs": [
        {
          "annotation": {
            "distance": [1095.1, 1095.1],
            "duration": [60, 60],
            "maxspeed": [{ "speed": 50, "unit": "km/h" }, { "unknown": true }]
          },
          "steps": [
            {
              "maneuver": { "type": "depart" },
              "geometry": { "coordinates": [[106.0, 10.0], [106.01, 10.0]] },
              "intersections": [{ "mapbox_streets_v8": { "class": "trunk" } }]
            },
            {
              "maneuver": { "type": "turn" },
              "geometry": { "coordinates": [[106.01, 10.0], [106.02, 10.0]] },
              "intersections": [{ "mapbox_streets_v8": { "class": "motorway" } }]
            },
            {
              "maneuver": { "type": "arrive" },
              "geometry": { "coordinates": [[106.02, 10.0], [106.02, 10.0]] },
              "intersections": [{}]
            }
          ]
        },
        {
          "annotation": {
            "distance": [1095.1],
            "duration": [55],
            "maxspeed": [{ "speed": 30, "unit": "mph" }]
          },
          "steps": [
            {
              "maneuver": { "type": "depart" },
              "geometry": { "coordinates": [[106.02, 10.0], [106.03, 10.0]] },
              "intersections": [{ "mapbox_streets_v8": { "class": "street" } }]
            },
            {
              "maneuver": { "type": "arrive" },
              "geometry": { "coordinates": [[106.03, 10.0], [106.03, 10.0]] },
              "intersections": [{}]
            }
          ]
        }
      ]
    }
  ]
}
```

- [ ] **Step 3: Viết test `src/lib/routing/road-class.test.ts`**

```ts
import { describe, expect, it } from 'vitest';
import { legRoadClasses, toRoadClass, type MapboxStep } from './road-class';

const step = (cls: string | undefined, n: number, type = 'turn'): MapboxStep => ({
  maneuver: { type },
  geometry: { coordinates: Array.from({ length: n }, (_, i) => [106 + i * 0.01, 10]) },
  intersections: [cls === undefined ? {} : { mapbox_streets_v8: { class: cls } }],
});

describe('toRoadClass', () => {
  it('giữ 4 loại chính, còn lại là other, thiếu là null', () => {
    expect(toRoadClass('motorway')).toBe('motorway');
    expect(toRoadClass('trunk')).toBe('trunk');
    expect(toRoadClass('primary')).toBe('primary');
    expect(toRoadClass('secondary')).toBe('secondary');
    expect(toRoadClass('motorway_link')).toBe('other');
    expect(toRoadClass('street')).toBe('other');
    expect(toRoadClass(undefined)).toBeNull();
  });
});

describe('legRoadClasses', () => {
  it('mỗi step chiếm (số toạ độ − 1) đoạn, bỏ step arrive', () => {
    expect(legRoadClasses([step('trunk', 3), step('motorway', 2), step(undefined, 2, 'arrive')], 3)).toEqual([
      'trunk',
      'trunk',
      'motorway',
    ]);
  });

  it('step thiếu class → null cho các đoạn của step đó', () => {
    expect(legRoadClasses([step(undefined, 2), step('primary', 2)], 2)).toEqual([null, 'primary']);
  });

  it('tổng số đoạn lệch → toàn null', () => {
    expect(legRoadClasses([step('trunk', 4)], 2)).toEqual([null, null]);
  });

  it('không có steps → toàn null', () => {
    expect(legRoadClasses(undefined, 2)).toEqual([null, null]);
    expect(legRoadClasses([], 1)).toEqual([null]);
  });
});
```

- [ ] **Step 4: Chạy test, xác nhận FAIL**

Run: `npx vitest run src/lib/routing/road-class.test.ts`
Expected: FAIL — không tìm thấy module `./road-class`.

- [ ] **Step 5: Viết `src/lib/routing/road-class.ts`**

```ts
import type { RoadClass } from './types';

export interface MapboxStep {
  maneuver?: { type?: string };
  geometry?: { coordinates: unknown[] };
  intersections?: { mapbox_streets_v8?: { class?: string } }[];
}

const MAIN: readonly RoadClass[] = ['motorway', 'trunk', 'primary', 'secondary'];

export function toRoadClass(cls: string | undefined): RoadClass | null {
  if (!cls) return null;
  return (MAIN as readonly string[]).includes(cls) ? (cls as RoadClass) : 'other';
}

/**
 * Loại đường cho từng đoạn của một leg. Mỗi step (trừ 'arrive') chiếm (số toạ độ − 1) đoạn liên tiếp.
 * Nếu tổng không khớp segCount thì không đoán: trả toàn null.
 */
export function legRoadClasses(steps: MapboxStep[] | undefined, segCount: number): (RoadClass | null)[] {
  const nulls = () => new Array<RoadClass | null>(segCount).fill(null);
  if (!steps?.length) return nulls();
  const out: (RoadClass | null)[] = [];
  for (const s of steps) {
    if (s.maneuver?.type === 'arrive') continue;
    const n = (s.geometry?.coordinates.length ?? 0) - 1;
    if (n <= 0) continue;
    const cls = toRoadClass(s.intersections?.[0]?.mapbox_streets_v8?.class);
    for (let i = 0; i < n; i++) out.push(cls);
  }
  return out.length === segCount ? out : nulls();
}
```

- [ ] **Step 6: Chạy test, xác nhận PASS**

Run: `npx vitest run src/lib/routing/road-class.test.ts`
Expected: PASS (5 test).

- [ ] **Step 7: Commit**

```bash
git add src/lib/routing/types.ts src/lib/routing/road-class.ts src/lib/routing/road-class.test.ts src/lib/routing/__fixtures__/mapbox-3stops-steps.json
git commit -m "feat(routing): derive per-segment road class from Mapbox steps"
```

---

### Task 2: Mapbox trả `segRoadClass`

**Files:**
- Modify: `src/lib/routing/mapbox.ts`
- Create: `src/lib/routing/mapbox-steps.test.ts`

- [ ] **Step 1: Viết test `src/lib/routing/mapbox-steps.test.ts`**

```ts
import { describe, expect, it, vi } from 'vitest';
import plain from './__fixtures__/mapbox-3stops.json';
import withSteps from './__fixtures__/mapbox-3stops-steps.json';
import { buildRouteResult, MapboxRoutingProvider, type MapboxDirectionsResponse } from './mapbox';

describe('buildRouteResult + steps', () => {
  it('có steps → segRoadClass theo từng đoạn', () => {
    const r = buildRouteResult(withSteps as unknown as MapboxDirectionsResponse);
    expect(r.segRoadClass).toEqual(['trunk', 'motorway', 'other']);
    expect(r.segMaxspeedKmh).toEqual([50, null, 48]);
  });

  it('không có steps → không có segRoadClass', () => {
    const r = buildRouteResult(plain as unknown as MapboxDirectionsResponse);
    expect(r.segRoadClass).toBeUndefined();
  });

  it('provider gửi steps=true', async () => {
    const fetchImpl = vi.fn(async () => Response.json(withSteps));
    const p = new MapboxRoutingProvider('tok', fetchImpl as unknown as typeof fetch);
    await p.route([
      { lat: 10, lng: 106 },
      { lat: 10, lng: 106.02 },
      { lat: 10, lng: 106.03 },
    ]);
    const url = new URL((fetchImpl.mock.calls[0] as unknown as [string])[0]);
    expect(url.searchParams.get('steps')).toBe('true');
  });
});
```

- [ ] **Step 2: Chạy test, xác nhận FAIL**

Run: `npx vitest run src/lib/routing/mapbox-steps.test.ts`
Expected: FAIL — `segRoadClass` là `undefined` ở test đầu, `steps` là `null` ở test cuối.

- [ ] **Step 3: Sửa `src/lib/routing/mapbox.ts`**

Thêm import ở đầu file:

```ts
import { legRoadClasses, type MapboxStep } from './road-class';
```

Đổi `RoadClass` vào import kiểu hiện có:

```ts
import { RoutingError, type RoadClass, type RouteResult, type RoutingProvider } from './types';
```

Đổi `interface MapboxLeg` thành:

```ts
interface MapboxLeg {
  annotation?: { distance: number[]; duration: number[]; maxspeed?: MapboxMaxspeed[] };
  steps?: MapboxStep[];
}
```

Trong `buildRouteResult`, thêm sau `const legEndIndex: number[] = [];`:

```ts
  const segRoadClass: (RoadClass | null)[] = [];
  const hasSteps = (route.legs ?? []).some((l) => Array.isArray(l.steps));
```

Trong vòng `for (const leg of route.legs ?? [])`, thêm ngay trước `legEndIndex.push(segDistanceM.length);`:

```ts
    segRoadClass.push(...legRoadClasses(leg.steps, a.distance.length));
```

Đổi object trả về: thêm dòng cuối sau `totalDurationS: route.duration,`:

```ts
    ...(hasSteps ? { segRoadClass } : {}),
```

Trong `MapboxRoutingProvider.route`, thêm vào `URLSearchParams` sau `annotations: ...`:

```ts
      steps: 'true',
```

- [ ] **Step 4: Chạy test routing, xác nhận PASS**

Run: `npx vitest run src/lib/routing`
Expected: PASS toàn bộ (gồm `mapbox.test.ts` cũ không đổi).

- [ ] **Step 5: Commit**

```bash
git add src/lib/routing/mapbox.ts src/lib/routing/mapbox-steps.test.ts
git commit -m "feat(routing): request Mapbox steps and return segRoadClass"
```

---

### Task 3: Fake provider có dữ liệu tốc độ

**Files:**
- Modify: `src/lib/routing/fake.ts`, `src/lib/routing/fake.test.ts`

- [ ] **Step 1: Sửa test `src/lib/routing/fake.test.ts`**

Thay dòng `expect(r.segMaxspeedKmh.every((v) => v === null)).toBe(true);` bằng:

```ts
    // Chặng 1: biển 50 thật; các chặng sau: không biển, đường trunk (→ 80 ước lượng ở GĐ2)
    expect(r.segMaxspeedKmh.slice(0, 10).every((v) => v === 50)).toBe(true);
    expect(r.segMaxspeedKmh.slice(10).every((v) => v === null)).toBe(true);
    expect(r.segRoadClass).toHaveLength(20);
    expect(r.segRoadClass!.slice(0, 10).every((v) => v === 'primary')).toBe(true);
    expect(r.segRoadClass!.slice(10).every((v) => v === 'trunk')).toBe(true);
```

- [ ] **Step 2: Chạy test, xác nhận FAIL**

Run: `npx vitest run src/lib/routing/fake.test.ts`
Expected: FAIL ở kỳ vọng `v === 50`.

- [ ] **Step 3: Sửa `src/lib/routing/fake.ts`**

Đổi import kiểu:

```ts
import type { RoadClass, RouteResult, RoutingProvider } from './types';
```

Thêm hằng số dưới `const SPEED_MPS = 60 / 3.6;`:

```ts
/** Dữ liệu tốc độ giả cho E2E GĐ2: chặng 1 có biển 50, các chặng sau là trunk không biển. */
const FIRST_LEG_MAXSPEED = 50;
```

Trong object trả về, thay `segMaxspeedKmh: segDistanceM.map(() => null),` bằng:

```ts
      segMaxspeedKmh: segDistanceM.map((_, i) => (i < STEPS_PER_LEG ? FIRST_LEG_MAXSPEED : null)),
      segRoadClass: segDistanceM.map((_, i): RoadClass => (i < STEPS_PER_LEG ? 'primary' : 'trunk')),
```

- [ ] **Step 4: Chạy toàn bộ test, xác nhận PASS**

Run: `npm test`
Expected: PASS toàn bộ.

- [ ] **Step 5: Commit**

```bash
git add src/lib/routing/fake.ts src/lib/routing/fake.test.ts
git commit -m "test(routing): fake provider emits speed limits and road classes"
```

---

### Task 4: Vùng tốc độ (`zones.ts`)

**Files:**
- Create: `src/lib/speed/zones.ts`, `src/lib/speed/zones.test.ts`

- [ ] **Step 1: Viết test `src/lib/speed/zones.test.ts`**

```ts
import { describe, expect, it } from 'vitest';
import type { RoadClass, RouteResult } from '@/lib/routing/types';
import { buildSpeedZones, segmentLimit, toSpeedRoute, zoneAt } from './zones';

function route(maxspeed: (number | null)[], cls?: (RoadClass | null)[]): RouteResult {
  const n = maxspeed.length;
  return {
    geometry: Array.from({ length: n + 1 }, (_, i) => [106 + i * 0.01, 10] as [number, number]),
    segDistanceM: new Array(n).fill(1000),
    segDurationS: new Array(n).fill(50),
    segMaxspeedKmh: maxspeed,
    legEndIndex: [n],
    totalDistanceM: n * 1000,
    totalDurationS: n * 50,
    ...(cls ? { segRoadClass: cls } : {}),
  };
}

describe('segmentLimit', () => {
  it('ưu tiên maxspeed thật', () => {
    expect(segmentLimit(route([60], ['motorway']), 0)).toEqual({ kmh: 60, estimated: false });
  });
  it('thiếu maxspeed → mặc định theo loại đường', () => {
    const r = route([null, null, null, null, null], ['motorway', 'trunk', 'primary', 'secondary', 'other']);
    expect([0, 1, 2, 3, 4].map((i) => segmentLimit(r, i))).toEqual([
      { kmh: 90, estimated: true },
      { kmh: 80, estimated: true },
      { kmh: 80, estimated: true },
      null,
      null,
    ]);
  });
  it('chuyến cũ không có segRoadClass → null', () => {
    expect(segmentLimit(route([null]), 0)).toBeNull();
  });
});

describe('buildSpeedZones', () => {
  it('gộp đoạn liền nhau cùng giới hạn, tách khi khác estimated hoặc có khoảng trống', () => {
    const r = route([50, 50, null, null, 80, null, 90], [null, null, 'trunk', 'trunk', null, 'other', null]);
    expect(buildSpeedZones(r)).toEqual([
      { fromSeg: 0, toSeg: 1, kmh: 50, estimated: false },
      { fromSeg: 2, toSeg: 3, kmh: 80, estimated: true },
      { fromSeg: 4, toSeg: 4, kmh: 80, estimated: false },
      { fromSeg: 6, toSeg: 6, kmh: 90, estimated: false },
    ]);
  });
});

describe('zoneAt', () => {
  const zones = buildSpeedZones(route([50, 50, null, 90], [null, null, 'other', null]));
  it('tìm vùng chứa đoạn', () => {
    expect(zoneAt(zones, 0)).toEqual({ kmh: 50, estimated: false });
    expect(zoneAt(zones, 1)).toEqual({ kmh: 50, estimated: false });
    expect(zoneAt(zones, 3)).toEqual({ kmh: 90, estimated: false });
  });
  it('đoạn nằm ngoài mọi vùng → null', () => {
    expect(zoneAt(zones, 2)).toBeNull();
    expect(zoneAt(zones, 99)).toBeNull();
    expect(zoneAt([], 0)).toBeNull();
  });
});

describe('toSpeedRoute', () => {
  it('giữ geometry và kèm zones', () => {
    const r = route([50]);
    expect(toSpeedRoute(r)).toEqual({ geometry: r.geometry, zones: [{ fromSeg: 0, toSeg: 0, kmh: 50, estimated: false }] });
  });
});
```

- [ ] **Step 2: Chạy test, xác nhận FAIL**

Run: `npx vitest run src/lib/speed/zones.test.ts`
Expected: FAIL — không tìm thấy module `./zones`.

- [ ] **Step 3: Viết `src/lib/speed/zones.ts`**

```ts
import type { RoadClass, RouteResult } from '@/lib/routing/types';
import type { LngLat } from '@/lib/types';

export interface SpeedLimit {
  kmh: number;
  /** true = suy ra từ loại đường (tham khảo), false = biển OSM */
  estimated: boolean;
}

export interface SpeedZone extends SpeedLimit {
  /** chỉ số đoạn đầu và cuối (bao gồm) */
  fromSeg: number;
  toSeg: number;
}

/** Dữ liệu tối thiểu trang tài xế cần để tra giới hạn tốc độ. */
export interface SpeedRoute {
  geometry: LngLat[];
  zones: SpeedZone[];
}

/** Mặc định xe con ngoài khu dân cư (TT 38/2024/TT-BGTVT), chọn mức thận trọng. */
export const DEFAULT_LIMIT_KMH: Record<RoadClass, number | null> = {
  motorway: 90,
  trunk: 80,
  primary: 80,
  secondary: null,
  other: null,
};

export function segmentLimit(route: RouteResult, seg: number): SpeedLimit | null {
  const real = route.segMaxspeedKmh[seg];
  if (real != null) return { kmh: real, estimated: false };
  const cls = route.segRoadClass?.[seg] ?? null;
  const def = cls ? DEFAULT_LIMIT_KMH[cls] : null;
  return def == null ? null : { kmh: def, estimated: true };
}

export function buildSpeedZones(route: RouteResult): SpeedZone[] {
  const zones: SpeedZone[] = [];
  for (let i = 0; i < route.segDistanceM.length; i++) {
    const l = segmentLimit(route, i);
    if (!l) continue;
    const last = zones[zones.length - 1];
    if (last && last.toSeg === i - 1 && last.kmh === l.kmh && last.estimated === l.estimated) last.toSeg = i;
    else zones.push({ fromSeg: i, toSeg: i, kmh: l.kmh, estimated: l.estimated });
  }
  return zones;
}

/** Giới hạn của đoạn seg (tìm nhị phân trên zones đã sắp theo fromSeg). */
export function zoneAt(zones: SpeedZone[], seg: number): SpeedLimit | null {
  let lo = 0;
  let hi = zones.length - 1;
  let found = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (zones[mid].fromSeg <= seg) {
      found = mid;
      lo = mid + 1;
    } else hi = mid - 1;
  }
  if (found < 0 || seg > zones[found].toSeg) return null;
  return { kmh: zones[found].kmh, estimated: zones[found].estimated };
}

export function toSpeedRoute(route: RouteResult): SpeedRoute {
  return { geometry: route.geometry, zones: buildSpeedZones(route) };
}
```

- [ ] **Step 4: Chạy test, xác nhận PASS**

Run: `npx vitest run src/lib/speed/zones.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/lib/speed/zones.ts src/lib/speed/zones.test.ts
git commit -m "feat(speed): per-segment limits with road-class defaults and zone lookup"
```

---

### Task 5: Tra giới hạn theo vị trí (`lookup.ts`)

**Files:**
- Create: `src/lib/speed/lookup.ts`, `src/lib/speed/lookup.test.ts`

- [ ] **Step 1: Viết test `src/lib/speed/lookup.test.ts`**

```ts
import { describe, expect, it } from 'vitest';
import type { LngLat } from '@/lib/types';
import { createLimitTracker } from './lookup';
import type { SpeedRoute } from './zones';

// 1000 đoạn dọc vĩ tuyến 10°, mỗi đoạn 0,001° (~110 m)
const geometry: LngLat[] = Array.from({ length: 1001 }, (_, i) => [106 + i * 0.001, 10]);
const sr: SpeedRoute = {
  geometry,
  zones: [
    { fromSeg: 0, toSeg: 99, kmh: 50, estimated: false },
    { fromSeg: 500, toSeg: 999, kmh: 80, estimated: true },
  ],
};
const at = (seg: number, dLat = 0) => ({ lat: 10 + dLat, lng: 106 + (seg + 0.5) * 0.001 });

describe('createLimitTracker', () => {
  it('trả giới hạn của vùng chứa đoạn gần nhất', () => {
    const t = createLimitTracker(sr);
    expect(t.update(at(10))).toEqual({ offRoute: false, limit: { kmh: 50, estimated: false }, segIndex: 10 });
  });

  it('đoạn không thuộc vùng nào → limit null nhưng vẫn trên tuyến', () => {
    const t = createLimitTracker(sr);
    expect(t.update(at(200))).toEqual({ offRoute: false, limit: null, segIndex: 200 });
  });

  it('cách tuyến > 60 m → ngoài tuyến', () => {
    const t = createLimitTracker(sr);
    expect(t.update(at(10, 0.001))).toEqual({ offRoute: true, limit: null, segIndex: null }); // ~111 m
  });

  it('nhảy xa ngoài cửa sổ → quét lại toàn tuyến', () => {
    const t = createLimitTracker(sr);
    t.update(at(10));
    expect(t.update(at(900)).segIndex).toBe(900);
  });

  it('tuyến < 2 điểm → luôn ngoài tuyến', () => {
    const t = createLimitTracker({ geometry: [[106, 10]], zones: [] });
    expect(t.update(at(0))).toEqual({ offRoute: true, limit: null, segIndex: null });
  });
});
```

- [ ] **Step 2: Chạy test, xác nhận FAIL**

Run: `npx vitest run src/lib/speed/lookup.test.ts`
Expected: FAIL — không tìm thấy module `./lookup`.

- [ ] **Step 3: Viết `src/lib/speed/lookup.ts`**

```ts
import { nearestSegment, type SegmentHit } from '@/lib/geo';
import type { LatLng } from '@/lib/types';
import { zoneAt, type SpeedLimit, type SpeedRoute } from './zones';

export const LOOKUP = {
  /** xa tuyến hơn mức này thì không hiện biển */
  maxOffRouteM: 60,
  windowBack: 20,
  windowAhead: 400,
} as const;

export interface LimitReading {
  offRoute: boolean;
  limit: SpeedLimit | null;
  segIndex: number | null;
}

export interface LimitTracker {
  update(p: LatLng): LimitReading;
}

const OFF: LimitReading = { offRoute: true, limit: null, segIndex: null };

export function createLimitTracker(route: SpeedRoute): LimitTracker {
  const lastSeg = route.geometry.length - 2;
  let last: number | null = null;
  return {
    update(p) {
      if (lastSeg < 0) return OFF;
      let hit: SegmentHit | null =
        last === null ? null : nearestSegment(p, route.geometry, last - LOOKUP.windowBack, last + LOOKUP.windowAhead);
      if (!hit || hit.distanceM > LOOKUP.maxOffRouteM) hit = nearestSegment(p, route.geometry, 0, lastSeg);
      if (hit.distanceM > LOOKUP.maxOffRouteM) return OFF;
      last = hit.segIndex;
      return { offRoute: false, limit: zoneAt(route.zones, hit.segIndex), segIndex: hit.segIndex };
    },
  };
}
```

- [ ] **Step 4: Chạy test, xác nhận PASS**

Run: `npx vitest run src/lib/speed/lookup.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/lib/speed/lookup.ts src/lib/speed/lookup.test.ts
git commit -m "feat(speed): on-device speed limit lookup along the route"
```

---

### Task 6: Ước lượng tốc độ (`speed-source.ts`)

**Files:**
- Create: `src/lib/speed/speed-source.ts`, `src/lib/speed/speed-source.test.ts`

- [ ] **Step 1: Viết test `src/lib/speed/speed-source.test.ts`**

```ts
import { describe, expect, it } from 'vitest';
import { createSpeedEstimator, median } from './speed-source';

describe('median', () => {
  it('lẻ lấy giữa, chẵn lấy trung bình', () => {
    expect(median([3, 1, 2])).toBe(2);
    expect(median([1, 3])).toBe(2);
    expect(median([5])).toBe(5);
  });
});

describe('createSpeedEstimator', () => {
  it('dùng speedMps và làm mượt bằng trung vị 3 giá trị', () => {
    const e = createSpeedEstimator();
    expect(e.push({ lat: 10, lng: 106, tMs: 0, speedMps: 10 })).toBeCloseTo(36);
    expect(e.push({ lat: 10, lng: 106, tMs: 1000, speedMps: 30 })).toBeCloseTo(72); // (36+108)/2
    expect(e.push({ lat: 10, lng: 106, tMs: 2000, speedMps: 20 })).toBeCloseTo(72);
    expect(e.push({ lat: 10, lng: 106, tMs: 3000, speedMps: 0 })).toBeCloseTo(72); // [108,72,0] → 72
  });

  it('speedMps null → tính từ fix trước (1–30 s)', () => {
    const e = createSpeedEstimator();
    e.push({ lat: 10, lng: 106, tMs: 0, speedMps: null });
    // 0,001° kinh độ ở vĩ độ 10 ≈ 109,5 m trong 5 s ≈ 78,8 km/h
    const v = e.push({ lat: 10, lng: 106.001, tMs: 5000, speedMps: null });
    expect(v).toBeGreaterThan(78);
    expect(v).toBeLessThan(80);
  });

  it('không tính được → null và xoá lịch sử', () => {
    const e = createSpeedEstimator();
    e.push({ lat: 10, lng: 106, tMs: 0, speedMps: 20 });
    expect(e.push({ lat: 10, lng: 106.001, tMs: 500, speedMps: null })).toBeNull(); // dt < 1 s
    expect(e.push({ lat: 10, lng: 106, tMs: 60_000, speedMps: null })).toBeNull(); // dt > 30 s
    expect(e.push({ lat: 10, lng: 106, tMs: 61_000, speedMps: 10 })).toBeCloseTo(36);
  });

  it('bỏ speedMps âm hoặc không hữu hạn', () => {
    const e = createSpeedEstimator();
    expect(e.push({ lat: 10, lng: 106, tMs: 0, speedMps: -1 })).toBeNull();
    expect(e.push({ lat: 10, lng: 106, tMs: 0, speedMps: Number.NaN })).toBeNull();
  });
});
```

- [ ] **Step 2: Chạy test, xác nhận FAIL**

Run: `npx vitest run src/lib/speed/speed-source.test.ts`
Expected: FAIL — không tìm thấy module.

- [ ] **Step 3: Viết `src/lib/speed/speed-source.ts`**

```ts
import { haversineM } from '@/lib/geo';

export interface SpeedFix {
  lat: number;
  lng: number;
  tMs: number;
  speedMps: number | null;
}

export function median(xs: number[]): number {
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

const MIN_DT_S = 1;
const MAX_DT_S = 30;

/** Tốc độ km/h: ưu tiên GPS, nếu thiếu thì tính từ fix trước; trung vị của tối đa `window` giá trị. */
export function createSpeedEstimator(window = 3) {
  let prev: SpeedFix | null = null;
  let vals: number[] = [];
  return {
    push(f: SpeedFix): number | null {
      let v: number | null = null;
      if (f.speedMps !== null && Number.isFinite(f.speedMps) && f.speedMps >= 0) {
        v = f.speedMps * 3.6;
      } else if (f.speedMps === null && prev) {
        const dt = (f.tMs - prev.tMs) / 1000;
        if (dt >= MIN_DT_S && dt <= MAX_DT_S) v = (haversineM(prev, f) / dt) * 3.6;
      }
      prev = f;
      if (v === null) {
        vals = [];
        return null;
      }
      vals.push(v);
      if (vals.length > window) vals.shift();
      return median(vals);
    },
  };
}
```

- [ ] **Step 4: Chạy test, xác nhận PASS**

Run: `npx vitest run src/lib/speed/speed-source.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/lib/speed/speed-source.ts src/lib/speed/speed-source.test.ts
git commit -m "feat(speed): GPS speed estimator with fallback and median smoothing"
```

---

### Task 7: Máy trạng thái cảnh báo (`alert-machine.ts`)

**Files:**
- Create: `src/lib/speed/alert-machine.ts`, `src/lib/speed/alert-machine.test.ts`

- [ ] **Step 1: Viết test `src/lib/speed/alert-machine.test.ts`**

```ts
import { describe, expect, it } from 'vitest';
import { initialAlertState, stepAlert, type AlertAction, type AlertInput } from './alert-machine';
import type { SpeedLimit } from './zones';

const L50: SpeedLimit = { kmh: 50, estimated: false };
const L80: SpeedLimit = { kmh: 80, estimated: false };
const E80: SpeedLimit = { kmh: 80, estimated: true };

/** Chạy chuỗi input, trả về các action kèm thời điểm và trạng thái cuối. */
function run(inputs: AlertInput[]) {
  let s = initialAlertState();
  const out: (AlertAction & { t: number })[] = [];
  for (const i of inputs) {
    const r = stepAlert(s, i);
    s = r.state;
    out.push(...r.actions.map((a) => ({ ...a, t: i.tMs })));
  }
  return { state: s, actions: out };
}
const over = (r: ReturnType<typeof run>) => r.actions.filter((a) => a.type === 'overspeed');
const limits = (r: ReturnType<typeof run>) => r.actions.filter((a) => a.type === 'limit');
const seq = (pairs: [number, number | null][], limit: SpeedLimit | null = L50): AlertInput[] =>
  pairs.map(([tMs, speedKmh]) => ({ tMs, speedKmh, limit }));

describe('vượt tốc độ', () => {
  it('chưa cảnh báo khi vượt < 5 s, cảnh báo đúng lúc 5 s', () => {
    const r1 = run(seq([[0, 60], [1000, 60], [4999, 60]]));
    expect(over(r1)).toEqual([]);
    expect(r1.state.over).toBe(false);
    const r2 = run(seq([[0, 60], [5000, 60]]));
    expect(over(r2)).toEqual([{ type: 'overspeed', kmh: 50, t: 5000 }]);
    expect(r2.state.over).toBe(true);
  });

  it('chỉ tính là vượt khi > giới hạn + 5', () => {
    expect(over(run(seq([[0, 55], [6000, 55]])))).toEqual([]);
  });

  it('nhắc lại sau mỗi 30 s', () => {
    const r = run(seq([[0, 60], [5000, 60], [34_999, 60], [35_000, 60], [65_000, 60]]));
    expect(over(r).map((a) => a.t)).toEqual([5000, 35_000, 65_000]);
  });

  it('đang vượt, giảm vào khoảng (+2, +5] → vẫn giữ trạng thái vượt, không phát thêm', () => {
    const r = run(seq([[0, 60], [5000, 60], [6000, 54], [7000, 60]]));
    expect(r.state.over).toBe(true);
    expect(over(r).map((a) => a.t)).toEqual([5000]);
  });

  it('≤ giới hạn + 2 → hết vượt, lần sau phải đủ 5 s mới cảnh báo', () => {
    const r = run(seq([[0, 60], [5000, 60], [6000, 52], [7000, 60], [11_999, 60], [12_000, 60]]));
    expect(over(r).map((a) => a.t)).toEqual([5000, 12_000]);
  });

  it('chưa vượt mà rơi vào khoảng (+2, +5] → đếm lại từ đầu', () => {
    const r = run(seq([[0, 60], [3000, 54], [4000, 60], [8999, 60], [9000, 60]]));
    expect(over(r).map((a) => a.t)).toEqual([9000]);
  });

  it('mất giới hạn hoặc mất tốc độ → hết vượt', () => {
    const r1 = run([...seq([[0, 60], [5000, 60]]), { tMs: 6000, speedKmh: 60, limit: null }]);
    expect(r1.state.over).toBe(false);
    const r2 = run(seq([[0, 60], [5000, 60], [6000, null]]));
    expect(r2.state.over).toBe(false);
  });

  it('biển ước lượng vẫn cảnh báo vượt tốc độ', () => {
    const r = run(seq([[0, 90], [5000, 90]], E80));
    expect(over(r)).toEqual([{ type: 'overspeed', kmh: 80, t: 5000 }]);
  });
});

describe('đổi biển', () => {
  it('đọc giới hạn mới khi ổn định ≥ 3 s', () => {
    const r = run(seq([[0, 40], [1000, 40], [2999, 40], [3000, 40], [10_000, 40]], L80));
    expect(limits(r)).toEqual([{ type: 'limit', kmh: 80, t: 3000 }]);
    expect(r.state.settledLimit).toBe(80);
  });

  it('dao động giữa hai giới hạn → đếm lại', () => {
    const r = run([
      { tMs: 0, speedKmh: 40, limit: L80 },
      { tMs: 1000, speedKmh: 40, limit: L50 },
      { tMs: 2000, speedKmh: 40, limit: L80 },
      { tMs: 4999, speedKmh: 40, limit: L80 },
      { tMs: 5000, speedKmh: 40, limit: L80 },
    ]);
    expect(limits(r)).toEqual([{ type: 'limit', kmh: 80, t: 5000 }]);
  });

  it('biển ước lượng: chốt nhưng không đọc', () => {
    const r = run(seq([[0, 40], [3000, 40]], E80));
    expect(limits(r)).toEqual([]);
    expect(r.state.settledLimit).toBe(80);
  });

  it('limit null giữ giới hạn đã chốt, quay lại cùng giới hạn thì không đọc lại', () => {
    const r = run([
      ...seq([[0, 40], [3000, 40]], L80),
      { tMs: 4000, speedKmh: 40, limit: null },
      ...seq([[5000, 40], [9000, 40]], L80),
    ]);
    expect(limits(r).map((a) => a.t)).toEqual([3000]);
  });
});
```

- [ ] **Step 2: Chạy test, xác nhận FAIL**

Run: `npx vitest run src/lib/speed/alert-machine.test.ts`
Expected: FAIL — không tìm thấy module.

- [ ] **Step 3: Viết `src/lib/speed/alert-machine.ts`**

```ts
import type { SpeedLimit } from './zones';

export const ALERT = {
  overMarginKmh: 5,
  clearMarginKmh: 2,
  overHoldMs: 5_000,
  repeatMs: 30_000,
  limitStableMs: 3_000,
} as const;

export interface AlertState {
  over: boolean;
  overSince: number | null;
  lastOverAnnounceAt: number | null;
  /** giới hạn đã chốt (đã ổn định ≥ limitStableMs) */
  settledLimit: number | null;
  candidate: number | null;
  candidateSince: number | null;
}

export type AlertAction = { type: 'overspeed'; kmh: number } | { type: 'limit'; kmh: number };

export interface AlertInput {
  tMs: number;
  speedKmh: number | null;
  limit: SpeedLimit | null;
}

export function initialAlertState(): AlertState {
  return {
    over: false,
    overSince: null,
    lastOverAnnounceAt: null,
    settledLimit: null,
    candidate: null,
    candidateSince: null,
  };
}

export function stepAlert(prev: AlertState, input: AlertInput): { state: AlertState; actions: AlertAction[] } {
  const s: AlertState = { ...prev };
  const actions: AlertAction[] = [];
  const { tMs, speedKmh, limit } = input;

  // Đổi biển
  if (!limit || limit.kmh === s.settledLimit) {
    s.candidate = null;
    s.candidateSince = null;
  } else {
    if (s.candidate !== limit.kmh || s.candidateSince === null) {
      s.candidate = limit.kmh;
      s.candidateSince = tMs;
    }
    if (tMs - s.candidateSince >= ALERT.limitStableMs) {
      s.settledLimit = limit.kmh;
      s.candidate = null;
      s.candidateSince = null;
      if (!limit.estimated) actions.push({ type: 'limit', kmh: limit.kmh });
    }
  }

  // Vượt tốc độ
  const exceeding = limit !== null && speedKmh !== null && speedKmh > limit.kmh + ALERT.overMarginKmh;
  const clear = limit === null || speedKmh === null || speedKmh <= limit.kmh + ALERT.clearMarginKmh;
  if (exceeding) {
    if (s.overSince === null) s.overSince = tMs;
    if (!s.over) {
      if (tMs - s.overSince >= ALERT.overHoldMs) {
        s.over = true;
        s.lastOverAnnounceAt = tMs;
        actions.push({ type: 'overspeed', kmh: limit.kmh });
      }
    } else if (s.lastOverAnnounceAt === null || tMs - s.lastOverAnnounceAt >= ALERT.repeatMs) {
      s.lastOverAnnounceAt = tMs;
      actions.push({ type: 'overspeed', kmh: limit.kmh });
    }
  } else if (clear || !s.over) {
    s.over = false;
    s.overSince = null;
  }

  return { state: s, actions };
}
```

- [ ] **Step 4: Chạy test, xác nhận PASS**

Run: `npx vitest run src/lib/speed/alert-machine.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/lib/speed/alert-machine.ts src/lib/speed/alert-machine.test.ts
git commit -m "feat(speed): overspeed and limit-change alert state machine"
```

---

### Task 8: Giọng nói (`voice.ts`)

**Files:**
- Create: `src/lib/speed/voice.ts`, `src/lib/speed/voice.test.ts`

- [ ] **Step 1: Viết test `src/lib/speed/voice.test.ts`**

```ts
import { describe, expect, it } from 'vitest';
import { alertText, pickVietnameseVoice } from './voice';

describe('alertText', () => {
  it('câu đọc tiếng Việt', () => {
    expect(alertText({ type: 'overspeed', kmh: 80 })).toBe('Quá tốc độ, giới hạn 80');
    expect(alertText({ type: 'limit', kmh: 60 })).toBe('Giới hạn 60');
  });
});

describe('pickVietnameseVoice', () => {
  it('chọn giọng vi-*, không phân biệt hoa thường', () => {
    const voices = [{ lang: 'en-US' }, { lang: 'VI-vn' }, { lang: 'vi' }];
    expect(pickVietnameseVoice(voices)).toBe(voices[1]);
  });
  it('không có giọng tiếng Việt → null', () => {
    expect(pickVietnameseVoice([{ lang: 'en-US' }])).toBeNull();
  });
});
```

- [ ] **Step 2: Chạy test, xác nhận FAIL**

Run: `npx vitest run src/lib/speed/voice.test.ts`
Expected: FAIL — không tìm thấy module.

- [ ] **Step 3: Viết `src/lib/speed/voice.ts`**

```ts
import type { AlertAction } from './alert-machine';

export function alertText(a: AlertAction): string {
  return a.type === 'overspeed' ? `Quá tốc độ, giới hạn ${a.kmh}` : `Giới hạn ${a.kmh}`;
}

export function pickVietnameseVoice<V extends { lang: string }>(voices: V[]): V | null {
  return voices.find((v) => v.lang.toLowerCase().startsWith('vi')) ?? null;
}

export interface Voice {
  /** Gọi trong một thao tác chạm của người dùng (iOS bắt buộc) để mở khoá âm thanh. */
  unlock(): void;
  speak(text: string): void;
}

const BEEP_HZ = 880;
const BEEP_S = 0.3;

/** Chỉ gọi ở client. Không có giọng tiếng Việt hoặc speechSynthesis → tiếng bíp. */
export function createVoice(): Voice {
  let ctx: AudioContext | null = null;
  const synth = typeof window !== 'undefined' && 'speechSynthesis' in window ? window.speechSynthesis : null;

  const audio = (): AudioContext | null => {
    try {
      ctx ??= new AudioContext();
      return ctx;
    } catch {
      return null;
    }
  };

  const beep = () => {
    const c = audio();
    if (!c) return;
    try {
      const osc = c.createOscillator();
      const gain = c.createGain();
      osc.frequency.value = BEEP_HZ;
      osc.connect(gain);
      gain.connect(c.destination);
      osc.start();
      osc.stop(c.currentTime + BEEP_S);
    } catch {
      // bỏ qua: thiết bị không phát được âm thanh
    }
  };

  return {
    unlock() {
      void audio()?.resume().catch(() => undefined);
      try {
        synth?.speak(new SpeechSynthesisUtterance(''));
      } catch {
        // bỏ qua
      }
    },
    speak(text) {
      if (!synth) return beep();
      const voices = synth.getVoices();
      const vi = pickVietnameseVoice(voices);
      // Danh sách giọng có thể chưa tải xong (rỗng): vẫn đọc với lang vi-VN để trình duyệt tự chọn.
      if (voices.length > 0 && !vi) return beep();
      try {
        const u = new SpeechSynthesisUtterance(text);
        u.lang = vi?.lang ?? 'vi-VN';
        if (vi) {
          try {
            u.voice = vi;
          } catch {
            // một số môi trường không cho gán voice
          }
        }
        synth.speak(u);
      } catch {
        beep();
      }
    },
  };
}
```

- [ ] **Step 4: Chạy test, xác nhận PASS**

Run: `npx vitest run src/lib/speed/voice.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/lib/speed/voice.ts src/lib/speed/voice.test.ts
git commit -m "feat(speed): Vietnamese voice alerts with beep fallback"
```

---

### Task 9: Nội suy vị trí cho mô phỏng (`simulator.ts`)

**Files:**
- Create: `src/lib/speed/simulator.ts`, `src/lib/speed/simulator.test.ts`

- [ ] **Step 1: Viết test `src/lib/speed/simulator.test.ts`**

```ts
import { describe, expect, it } from 'vitest';
import type { LngLat } from '@/lib/types';
import { cumulativeDistances, pointAtDistance } from './simulator';

const g: LngLat[] = [
  [106, 10],
  [106.01, 10],
  [106.02, 10],
];
const cum = cumulativeDistances(g);

describe('cumulativeDistances', () => {
  it('bắt đầu 0, tăng dần, ~1095 m mỗi đoạn', () => {
    expect(cum).toHaveLength(3);
    expect(cum[0]).toBe(0);
    expect(cum[1]).toBeCloseTo(1095, -1);
    expect(cum[2]).toBeCloseTo(2 * cum[1], 6);
  });
});

describe('pointAtDistance', () => {
  it('nội suy tuyến tính trong đoạn', () => {
    const p = pointAtDistance(g, cum, cum[1] * 1.5);
    expect(p.lat).toBeCloseTo(10, 9);
    expect(p.lng).toBeCloseTo(106.015, 9);
  });
  it('kẹp vào hai đầu tuyến', () => {
    expect(pointAtDistance(g, cum, -5)).toEqual({ lat: 10, lng: 106 });
    expect(pointAtDistance(g, cum, 1e9)).toEqual({ lat: 10, lng: 106.02 });
  });
});
```

- [ ] **Step 2: Chạy test, xác nhận FAIL**

Run: `npx vitest run src/lib/speed/simulator.test.ts`
Expected: FAIL — không tìm thấy module.

- [ ] **Step 3: Viết `src/lib/speed/simulator.ts`**

```ts
import { haversineM } from '@/lib/geo';
import type { LatLng, LngLat } from '@/lib/types';

export function cumulativeDistances(geometry: LngLat[]): number[] {
  const cum = [0];
  for (let i = 1; i < geometry.length; i++) {
    const a = geometry[i - 1];
    const b = geometry[i];
    cum.push(cum[i - 1] + haversineM({ lat: a[1], lng: a[0] }, { lat: b[1], lng: b[0] }));
  }
  return cum;
}

/** Vị trí cách đầu tuyến distanceM (kẹp vào [0, tổng]). cum = cumulativeDistances(geometry). */
export function pointAtDistance(geometry: LngLat[], cum: number[], distanceM: number): LatLng {
  const last = geometry.length - 1;
  if (distanceM <= 0 || last <= 0) return { lat: geometry[0][1], lng: geometry[0][0] };
  if (distanceM >= cum[last]) return { lat: geometry[last][1], lng: geometry[last][0] };
  let lo = 0;
  let hi = last - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (cum[mid] <= distanceM) lo = mid;
    else hi = mid - 1;
  }
  const len = cum[lo + 1] - cum[lo];
  const f = len > 0 ? (distanceM - cum[lo]) / len : 0;
  const a = geometry[lo];
  const b = geometry[lo + 1];
  return { lat: a[1] + (b[1] - a[1]) * f, lng: a[0] + (b[0] - a[0]) * f };
}
```

- [ ] **Step 4: Chạy test, xác nhận PASS**

Run: `npx vitest run src/lib/speed/simulator.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/lib/speed/simulator.ts src/lib/speed/simulator.test.ts
git commit -m "feat(speed): route interpolation for simulation mode"
```

---

### Task 10: `SpeedPanel` và hook `useSpeedAlerts`

**Files:**
- Create: `src/components/SpeedPanel.tsx`, `src/app/trips/[id]/drive/useSpeedAlerts.ts`

- [ ] **Step 1: Viết `src/components/SpeedPanel.tsx`**

```tsx
'use client';

import type { SpeedLimit } from '@/lib/speed/zones';

export interface SpeedPanelProps {
  speedKmh: number | null;
  limit: SpeedLimit | null;
  offRoute: boolean;
  overspeed: boolean;
  muted: boolean;
  onToggleMute: () => void;
}

export function SpeedPanel({ speedKmh, limit, offRoute, overspeed, muted, onToggleMute }: SpeedPanelProps) {
  const ring = limit
    ? limit.estimated
      ? 'border-dashed border-red-600 text-black'
      : 'border-red-600 text-black'
    : 'border-gray-400 text-gray-500';
  return (
    <div
      className={`flex items-center justify-center gap-6 rounded p-3 ${overspeed ? 'animate-pulse bg-red-600 text-white' : ''}`}
    >
      <div className="text-center">
        <div className="text-7xl font-bold tabular-nums" data-testid="speed">
          {speedKmh === null ? '--' : Math.round(speedKmh)}
        </div>
        <div>km/h</div>
      </div>
      <div className="flex flex-col items-center gap-2">
        <div
          data-testid="speed-limit"
          data-estimated={limit ? String(limit.estimated) : undefined}
          data-overspeed={String(overspeed)}
          aria-label={
            limit ? `Giới hạn ${limit.kmh} km/h${limit.estimated ? ' (tham khảo)' : ''}` : 'Không có dữ liệu giới hạn'
          }
          className={`flex h-24 w-24 flex-col items-center justify-center rounded-full border-8 bg-white ${ring}`}
        >
          <span className="text-3xl font-bold tabular-nums">{limit ? limit.kmh : '—'}</span>
          {limit?.estimated && <span className="text-xs font-semibold">TK</span>}
        </div>
        {offRoute && <span className="text-sm">Ngoài tuyến</span>}
        <button
          type="button"
          onClick={onToggleMute}
          aria-label={muted ? 'Bật tiếng cảnh báo' : 'Tắt tiếng cảnh báo'}
          className="btn-secondary px-3 py-1 text-sm"
        >
          {muted ? '🔇 Đã tắt tiếng' : '🔊 Có tiếng'}
        </button>
      </div>
    </div>
  );
}
```

- [ ] **Step 2: Viết `src/app/trips/[id]/drive/useSpeedAlerts.ts`**

```ts
'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { toPositionInput } from '@/lib/driver/position';
import { THRESHOLDS } from '@/lib/progress/types';
import { initialAlertState, stepAlert } from '@/lib/speed/alert-machine';
import { createLimitTracker } from '@/lib/speed/lookup';
import { createSpeedEstimator, type SpeedFix } from '@/lib/speed/speed-source';
import { alertText, createVoice, type Voice } from '@/lib/speed/voice';
import type { SpeedLimit, SpeedRoute } from '@/lib/speed/zones';

const MUTED_KEY = 'speed-alerts-muted';

export interface SpeedView {
  speedKmh: number | null;
  limit: SpeedLimit | null;
  offRoute: boolean;
  overspeed: boolean;
}

const EMPTY: SpeedView = { speedKmh: null, limit: null, offRoute: false, overspeed: false };

export function useSpeedAlerts(route: SpeedRoute | null) {
  const tracker = useMemo(() => (route ? createLimitTracker(route) : null), [route]);
  const estimatorRef = useRef(createSpeedEstimator());
  const alertRef = useRef(initialAlertState());
  const voiceRef = useRef<Voice | null>(null);
  const mutedRef = useRef(false);
  const [muted, setMuted] = useState(false);
  const [view, setView] = useState<SpeedView>(EMPTY);

  const voice = useCallback((): Voice => (voiceRef.current ??= createVoice()), []);

  useEffect(() => {
    let stored = false;
    try {
      stored = localStorage.getItem(MUTED_KEY) === '1';
    } catch {
      // localStorage bị chặn
    }
    mutedRef.current = stored;
    setMuted(stored);
  }, []);

  // Mở khoá âm thanh ở lần chạm đầu tiên (vd. nút "Bắt đầu chuyến") — iOS bắt buộc.
  useEffect(() => {
    const onTap = () => voice().unlock();
    document.addEventListener('pointerdown', onTap, { once: true });
    return () => document.removeEventListener('pointerdown', onTap);
  }, [voice]);

  const push = useCallback(
    (f: SpeedFix) => {
      const speedKmh = estimatorRef.current.push(f);
      const reading = tracker ? tracker.update(f) : { offRoute: false, limit: null, segIndex: null };
      const { state, actions } = stepAlert(alertRef.current, { tMs: f.tMs, speedKmh, limit: reading.limit });
      alertRef.current = state;
      if (!mutedRef.current) for (const a of actions) voice().speak(alertText(a));
      setView({ speedKmh, limit: reading.limit, offRoute: reading.offRoute, overspeed: state.over });
    },
    [tracker, voice],
  );

  const toggleMute = useCallback(() => {
    const next = !mutedRef.current;
    mutedRef.current = next;
    setMuted(next);
    try {
      localStorage.setItem(MUTED_KEY, next ? '1' : '0');
    } catch {
      // bỏ qua
    }
    if (!next) voice().unlock();
  }, [voice]);

  const unlock = useCallback(() => voice().unlock(), [voice]);

  return { ...view, muted, toggleMute, unlock, push };
}

const GEO_OPTS: PositionOptions = { enableHighAccuracy: true, maximumAge: 0, timeout: 20_000 };

/** watchPosition riêng cho cảnh báo tốc độ (không đụng tới luồng gửi vị trí của GĐ1). */
export function useGpsSpeedFixes(enabled: boolean, onFix: (f: SpeedFix) => void) {
  const cb = useRef(onFix);
  useEffect(() => {
    cb.current = onFix;
  }, [onFix]);
  useEffect(() => {
    if (!enabled || typeof navigator === 'undefined' || !('geolocation' in navigator)) return;
    const id = navigator.geolocation.watchPosition(
      (pos) => {
        const p = toPositionInput(pos.coords, pos.timestamp);
        if (!p) return;
        if (p.accuracyM !== null && p.accuracyM > THRESHOLDS.maxAccuracyM) return;
        cb.current({ lat: p.lat, lng: p.lng, tMs: pos.timestamp, speedMps: p.speedMps });
      },
      () => undefined, // lỗi quyền/GPS đã được DriverConsole hiển thị
      GEO_OPTS,
    );
    return () => navigator.geolocation.clearWatch(id);
  }, [enabled]);
}
```

- [ ] **Step 3: Kiểm tra kiểu và lint**

Run: `npm run typecheck && npm run lint`
Expected: không lỗi.

- [ ] **Step 4: Commit**

```bash
git add src/components/SpeedPanel.tsx "src/app/trips/[id]/drive/useSpeedAlerts.ts"
git commit -m "feat(speed): speed panel component and useSpeedAlerts hook"
```

---

### Task 11: Tích hợp trang tài xế và chế độ mô phỏng

**Files:**
- Create: `src/app/trips/[id]/drive/SpeedAlerts.tsx`, `src/app/trips/[id]/drive/SimConsole.tsx`
- Modify: `src/app/trips/[id]/drive/page.tsx`, `src/app/trips/[id]/drive/DriverConsole.tsx`

- [ ] **Step 1: Viết `src/app/trips/[id]/drive/SpeedAlerts.tsx`**

```tsx
'use client';

import { SpeedPanel } from '@/components/SpeedPanel';
import type { SpeedRoute } from '@/lib/speed/zones';
import { useGpsSpeedFixes, useSpeedAlerts } from './useSpeedAlerts';

/** Tốc độ + biển giới hạn dùng GPS thật. fallbackSpeedKmh: tốc độ máy chủ báo khi GPS chưa có. */
export function SpeedAlerts({
  route,
  active,
  fallbackSpeedKmh,
}: {
  route: SpeedRoute;
  active: boolean;
  fallbackSpeedKmh: number | null;
}) {
  const a = useSpeedAlerts(route);
  useGpsSpeedFixes(active, a.push);
  return (
    <SpeedPanel
      speedKmh={a.speedKmh ?? fallbackSpeedKmh}
      limit={a.limit}
      offRoute={a.offRoute}
      overspeed={a.overspeed}
      muted={a.muted}
      onToggleMute={a.toggleMute}
    />
  );
}
```

- [ ] **Step 2: Viết `src/app/trips/[id]/drive/SimConsole.tsx`**

```tsx
'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { SpeedPanel } from '@/components/SpeedPanel';
import { cumulativeDistances, pointAtDistance } from '@/lib/speed/simulator';
import type { SpeedRoute } from '@/lib/speed/zones';
import { useSpeedAlerts } from './useSpeedAlerts';

const TICK_MS = 500;
const RATES = [1, 5, 20] as const;

export function SimConsole({ tripId, title, route }: { tripId: string; title: string; route: SpeedRoute }) {
  const cum = useMemo(() => cumulativeDistances(route.geometry), [route]);
  const totalM = cum[cum.length - 1] ?? 0;
  const a = useSpeedAlerts(route);
  const { push, unlock } = a;

  const [running, setRunning] = useState(false);
  const [speedKmh, setSpeedKmh] = useState(60);
  const [rate, setRate] = useState<number>(1);
  const [distM, setDistM] = useState(0);
  const [jumpKm, setJumpKm] = useState('');
  const sim = useRef({ speedKmh: 60, rate: 1, distM: 0, tMs: 0 });

  const emit = () => {
    const s = sim.current;
    const p = pointAtDistance(route.geometry, cum, s.distM);
    push({ lat: p.lat, lng: p.lng, tMs: s.tMs, speedMps: s.speedKmh / 3.6 });
    setDistM(s.distM);
  };

  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => {
      const s = sim.current;
      const dt = TICK_MS * s.rate;
      s.tMs += dt;
      s.distM = Math.min(totalM, s.distM + (s.speedKmh / 3.6) * (dt / 1000));
      const p = pointAtDistance(route.geometry, cum, s.distM);
      push({ lat: p.lat, lng: p.lng, tMs: s.tMs, speedMps: s.speedKmh / 3.6 });
      setDistM(s.distM);
      if (s.distM >= totalM) setRunning(false);
    }, TICK_MS);
    return () => clearInterval(id);
  }, [running, totalM, cum, route, push]);

  const toggle = () => {
    unlock();
    setRunning((r) => !r);
  };

  const jump = () => {
    const km = Number(jumpKm.replace(',', '.'));
    if (!Number.isFinite(km)) return;
    sim.current.distM = Math.max(0, Math.min(totalM, km * 1000));
    emit();
  };

  return (
    <main className="mx-auto max-w-md space-y-4 p-4">
      <p className="rounded bg-amber-400 p-2 text-center font-bold text-black">MÔ PHỎNG — không gửi vị trí</p>
      <h1 className="text-lg font-semibold">{title}</h1>

      <SpeedPanel
        speedKmh={a.speedKmh}
        limit={a.limit}
        offRoute={a.offRoute}
        overspeed={a.overspeed}
        muted={a.muted}
        onToggleMute={a.toggleMute}
      />

      <p className="text-center tabular-nums">
        km {(distM / 1000).toFixed(2)} / {(totalM / 1000).toFixed(2)}
      </p>

      <button type="button" onClick={toggle} className="btn-primary w-full">
        {running ? 'Tạm dừng' : 'Bắt đầu mô phỏng'}
      </button>

      <label className="block">
        <span>Tốc độ: {speedKmh} km/h</span>
        <input
          type="range"
          min={0}
          max={140}
          step={5}
          value={speedKmh}
          aria-label="Tốc độ mô phỏng"
          onChange={(e) => {
            const v = Number(e.target.value);
            sim.current.speedKmh = v;
            setSpeedKmh(v);
          }}
          className="w-full"
        />
      </label>

      <label className="flex items-center gap-2">
        <span>Tua</span>
        <select
          aria-label="Tua"
          value={rate}
          onChange={(e) => {
            const v = Number(e.target.value);
            sim.current.rate = v;
            setRate(v);
          }}
          className="rounded border p-1"
        >
          {RATES.map((r) => (
            <option key={r} value={r}>
              x{r}
            </option>
          ))}
        </select>
      </label>

      <div className="flex items-center gap-2">
        <input
          inputMode="decimal"
          aria-label="Nhảy tới km"
          placeholder="km"
          value={jumpKm}
          onChange={(e) => setJumpKm(e.target.value)}
          className="w-24 rounded border p-1"
        />
        <button type="button" onClick={jump} className="btn-secondary">
          Nhảy
        </button>
      </div>

      <a href={`/trips/${tripId}/drive`} className="block text-center underline">
        Về trang tài xế thật
      </a>
    </main>
  );
}
```

- [ ] **Step 3: Thay toàn bộ `src/app/trips/[id]/drive/page.tsx`**

```tsx
import { notFound, redirect } from 'next/navigation';
import { getOwner } from '@/lib/auth/get-owner';
import { getOwnedTrip } from '@/lib/db/trips';
import { toSpeedRoute } from '@/lib/speed/zones';
import { DriverConsole } from './DriverConsole';
import { SimConsole } from './SimConsole';

export const dynamic = 'force-dynamic';

export default async function DrivePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ sim?: string }>;
}) {
  const { id } = await params;
  const { sim } = await searchParams;
  const owner = await getOwner();
  if (!owner) redirect('/login');
  const trip = await getOwnedTrip(owner.id, id);
  if (!trip) notFound();
  const speedRoute = toSpeedRoute(trip.route);
  if (sim === '1') return <SimConsole key={id} tripId={id} title={trip.title} route={speedRoute} />;
  return (
    <DriverConsole key={id} tripId={id} title={trip.title} initialStatus={trip.status} speedRoute={speedRoute} />
  );
}
```

- [ ] **Step 4: Sửa `src/app/trips/[id]/drive/DriverConsole.tsx` (thay đổi tối thiểu)**

Thêm import (sau dòng `import { kmText } ...`):

```tsx
import type { SpeedRoute } from '@/lib/speed/zones';
import { SpeedAlerts } from './SpeedAlerts';
```

Đổi chữ ký component:

```tsx
export function DriverConsole({
  tripId,
  title,
  initialStatus,
  speedRoute,
}: {
  tripId: string;
  title: string;
  initialStatus: TripStatus;
  speedRoute: SpeedRoute;
}) {
```

Xoá dòng:

```tsx
  const speed = t.gpsSpeedKmh ?? t.server?.progress.speedKmh ?? null;
```

Thay khối:

```tsx
          <div className="text-center">
            <div className="text-7xl font-bold tabular-nums" data-testid="speed">
              {speed === null ? '--' : Math.round(speed)}
            </div>
            <div>km/h</div>
          </div>
```

bằng:

```tsx
          <SpeedAlerts
            route={speedRoute}
            active={t.tabLock === 'held'}
            fallbackSpeedKmh={t.gpsSpeedKmh ?? t.server?.progress.speedKmh ?? null}
          />
```

- [ ] **Step 5: Kiểm tra**

Run: `npm test && npm run typecheck && npm run lint`
Expected: không lỗi. Nếu `useDriverTracking` không còn ai dùng `gpsSpeedKmh` thì vẫn giữ nguyên (đang dùng ở `fallbackSpeedKmh`).

- [ ] **Step 6: Commit**

```bash
git add "src/app/trips/[id]/drive/SpeedAlerts.tsx" "src/app/trips/[id]/drive/SimConsole.tsx" "src/app/trips/[id]/drive/page.tsx" "src/app/trips/[id]/drive/DriverConsole.tsx"
git commit -m "feat(driver): speed limit sign, voice alerts and ?sim=1 simulation mode"
```

---

### Task 12: E2E chế độ mô phỏng

**Files:**
- Create: `e2e/speed-sim.spec.ts`

- [ ] **Step 1: Viết `e2e/speed-sim.spec.ts`**

```ts
import { expect, test, type Page } from '@playwright/test';
import { createClient } from '@supabase/supabase-js';

const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
  auth: { persistSession: false },
});
const OWNER = process.env.E2E_OWNER_EMAIL!;

async function login(page: Page) {
  await admin.auth.admin.createUser({ email: OWNER, email_confirm: true }); // bỏ qua lỗi "đã tồn tại"
  const { data, error } = await admin.auth.admin.generateLink({ type: 'magiclink', email: OWNER });
  if (error) throw error;
  await page.goto(`/auth/confirm?token_hash=${data.properties.hashed_token}&type=magiclink`);
  await page.getByRole('button', { name: 'Đăng nhập' }).click();
  await expect(page).toHaveURL('http://localhost:3000/');
}

// Fake provider: chặng 1 (A→B) biển 50 thật; chặng 2 (B→C) trunk → 80 ước lượng.
const STOPS = [
  { name: 'Điểm A', lat: 10.0, lng: 106.0, plannedDwellMin: 0 },
  { name: 'Điểm B', lat: 10.0, lng: 106.01, plannedDwellMin: 0 },
  { name: 'Điểm C', lat: 10.0, lng: 106.02, plannedDwellMin: 0 },
];

test('mô phỏng: vượt tốc độ → biển đỏ và đọc cảnh báo; chặng sau là biển ước lượng', async ({ page }) => {
  await page.addInitScript(() => {
    const spoken: string[] = [];
    (window as unknown as { __spoken: string[] }).__spoken = spoken;
    const fake = {
      getVoices: () => [{ lang: 'vi-VN', name: 'Test VI' }],
      speak: (u: SpeechSynthesisUtterance) => {
        if (u.text) spoken.push(u.text);
      },
      cancel: () => undefined,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    };
    Object.defineProperty(window, 'speechSynthesis', { value: fake, configurable: true });
  });

  await login(page);
  const res = await page.request.post('/api/trips', { data: { title: 'E2E tốc độ', stops: STOPS } });
  expect(res.status()).toBe(201);
  const { id } = (await res.json()) as { id: string };

  await page.goto(`/trips/${id}/drive?sim=1`);
  await expect(page.getByText('MÔ PHỎNG — không gửi vị trí')).toBeVisible();

  await page.getByLabel('Tốc độ mô phỏng').fill('70');
  await page.getByLabel('Tua').selectOption('5');
  await page.getByRole('button', { name: 'Bắt đầu mô phỏng' }).click();

  const sign = page.getByTestId('speed-limit');
  await expect(sign).toContainText('50', { timeout: 10_000 });
  await expect(sign).toHaveAttribute('data-estimated', 'false');
  await expect(sign).toHaveAttribute('data-overspeed', 'true', { timeout: 10_000 });
  await expect
    .poll(() => page.evaluate(() => (window as unknown as { __spoken: string[] }).__spoken))
    .toContain('Quá tốc độ, giới hạn 50');

  // Nhảy sang chặng 2 (km 1,6): biển 80 ước lượng, 70 km/h không vượt
  await page.getByRole('button', { name: 'Tạm dừng' }).click();
  await page.getByLabel('Nhảy tới km').fill('1.6');
  await page.getByRole('button', { name: 'Nhảy' }).click();
  await expect(sign).toContainText('80');
  await expect(sign).toContainText('TK');
  await expect(sign).toHaveAttribute('data-estimated', 'true');
});
```

- [ ] **Step 2: Chạy E2E**

Điều kiện: Supabase local đang chạy (`npx supabase status`) và **cổng 3000 trống** (phiên GĐ1 có thể đang dùng). Kiểm tra cổng:

Run (PowerShell): `Get-NetTCPConnection -LocalPort 3000 -State Listen -ErrorAction SilentlyContinue`
Expected: không có kết quả. Nếu cổng đang bận hoặc Supabase không chạy: **không** dừng tiến trình của người khác — bỏ qua bước này, ghi rõ trong báo cáo là E2E chưa chạy và lý do.

Run: `npx playwright test e2e/speed-sim.spec.ts`
Expected: 1 passed.

- [ ] **Step 3: Commit**

```bash
git add e2e/speed-sim.spec.ts
git commit -m "test(e2e): simulation mode overspeed alert and estimated limit"
```

---

### Task 13: Kiểm tra cuối

- [ ] **Step 1: Toàn bộ kiểm tra tĩnh và unit**

Run: `npm test && npm run typecheck && npm run lint && npm run build`
Expected: tất cả thành công.

- [ ] **Step 2: Chạy lại E2E GĐ1 nếu cổng 3000 trống**

Run: `npx playwright test`
Expected: tất cả passed (`trip-flow.spec.ts` vẫn xanh với `SpeedAlerts` trong `DriverConsole`).
