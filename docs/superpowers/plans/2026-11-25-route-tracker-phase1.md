# Route Tracker — Giai đoạn 1 (MVP): Kế hoạch triển khai

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Xây website cho phép chủ chuyến dán link chỉ đường Google Maps để tạo lịch trình, chạy trang tài xế gửi GPS từ điện thoại, và cho người thân xem vị trí, timeline, ETA theo thời gian thực qua một link bí mật.

**Architecture:** Next.js 15 (App Router) trên Vercel. Mọi thao tác ghi đi qua API route và dùng Supabase service role sau khi đã kiểm tra quyền. Logic nghiệp vụ (đọc link, tính đường, xử lý vị trí, ETA, timeline) là hàm thuần trong `src/lib`, có unit test. Người xem nhận cập nhật qua Supabase Realtime Broadcast; khi mất kênh thì chuyển sang polling.

**Tech Stack:** Next.js 15 + TypeScript, Supabase (Postgres, Auth magic link, Realtime), Mapbox Directions API, MapLibre GL JS + OpenFreeMap, Zod 3, idb-keyval, Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-11-25-route-tracker-design.md`

---

## Thay đổi so với plan trong quá trình triển khai

Nội dung các Task bên dưới được giữ nguyên làm bản ghi lịch sử của kế hoạch; mã/lệnh trong đó có thể khác bản cuối. Danh sách này tổng hợp các điều chỉnh và sửa lỗi phát sinh qua review (theo `git log` và diff), kèm commit. Hành vi cuối cùng được mô tả trong spec. Hai số đếm test sai trong plan đã được sửa tại chỗ (Task 7: 5 test; Task 14: 4 + 3 + 6).

**Task 2 (geo)** — `419ea85`: chặn hình học suy biến (đoạn dài 0, mảng rỗng) trong `haversine`/`segment projection`, thêm test biên.

**Task 3–5 (gmaps-link)**
- `d230407`: giới hạn độ dài varint khi giải mã protobuf `geocode`, thêm test biên cho decoder.
- `31d5c36`: siết các trường hợp biên khi phân tích URL; ghim cách đọc `geocode` thô.
- `299c00d`: thêm timeout khi mở rộng link rút gọn; host rút gọn chỉ nhận `https`; hủy body của response redirect.

**Task 6 (RoutingProvider)** — `ea5f24d`: thêm timeout cho Mapbox; kiểm tra chặt hơn khi parse response; chọn provider chặt hơn (`provider.ts`); bổ sung test.

**Task 2/7 (hình học, route context)** — `4b2d847`: `positionAlong` chịu được đầu vào xấu (NaN, âm, Infinity, đúng biên `cumDist`) và đoạn cuối dài 0.

**Task 8 (ETA)** — `4b2d847`: `computeStopEtas` không throw khi `nowIso` không hợp lệ, `nextStopSeq` âm, `arrivedAt` không parse được (coi như vừa tới) hoặc `currentStopSeq` trỏ tới điểm không tồn tại.

**Task 9 (`processBatch`)**
- `f2b7f5a`: cửa sổ chiếu bị chặn phía trước theo tốc độ hợp lý (`max(500 m, Δt·45 m/s + 2·accuracy)`); chống "đi ngang qua" (điều kiện đến thêm: vị trí dọc tuyến cách stop ≤ 500 m); rời điểm dừng dùng `khoảng cách − accuracy > 400 m`; bỏ điểm có giờ GPS ở tương lai (`maxRecordedAt`, API đặt `now + 2 phút`). Thêm hằng `maxSpeedMps`, `minAheadM`, `arriveAlongM` vào `THRESHOLDS`.
- `b988b31`: điểm đầu tiên (chưa có `lastFixAt`) tìm trên toàn tuyến, chỉ giới hạn theo tốc độ từ điểm thứ hai trở đi (tránh kẹt khi tài xế bắt đầu giữa tuyến).
- `22deeea`: thêm `minRecordedAt` — API bỏ điểm trước `started_at` của chuyến.
- Cửa sổ lùi là −20 đoạn; phía trước không còn "+2000 đoạn" như spec/plan ban đầu.

**Task 10 (schema, share token)** — `57f28f4`: không đổi so với plan.

**Task 11 (Supabase, migration)**
- `1c9cb87`: file cấu hình Supabase CLI thực tế là `supabase/config.jsonc` (không phải `config.toml` như plan); `enable_signup = false`, `additional_redirect_urls` gồm `/auth/confirm`.
- `1fb4fea`: migration `20261126000000_positions_unique.sql` thêm unique `(trip_id, recorded_at)` trên `positions` và bỏ index thường cùng cột (gửi lại lô không trùng bản ghi).
- `22deeea`: migration `20261126010000_apply_position_batch.sql` — RPC `apply_position_batch` ghi nguyên tử (khóa dòng `trips`, chỉ khi `active`, từ chối lô có `last_fix_at` ≤ đã lưu, `execute` chỉ cho `service_role`). Task 17 và `lib/db/trips.ts` gọi RPC thay vì nhiều lệnh ghi riêng lẻ.

**Task 12 (đăng nhập)** — `ded16ec`: `/auth/confirm` chỉ hiện nút, token chỉ bị tiêu thụ khi bấm (POST, server action) để chống bộ quét link email; siết cookie (`secure` ở production) cho Supabase client và middleware (giữ cookie/header cache khi redirect); `scripts/create-owner.ts` kiểm tra `OWNER_EMAILS` (có `--force`).

**Task 13 (truy vấn)** — `1fb4fea`: `markTripStarted`/`markTripFinished` an toàn khi gọi lại; `finish` xóa `positions` bất cứ khi nào chuyến đã `finished`.

**Task 14 (snapshot, định dạng)** — `bdcdc3f`: siết test cho snapshot, biên của `format` (`hhmm` nửa đêm, `signalText`) và timeline (chuyến đã kết thúc, điểm chỉ có `departedAt`).

**Task 15 (broadcast)** — `d36719d`: timeout 3 giây cho REST broadcast, best-effort theo env (không có env hoặc lỗi chỉ ghi log), thêm contract test (`broadcast.test.ts`, stub `server-only` cho Vitest).

**Task 16–17 (API)** — `22deeea`: `positions` ghi bằng RPC; nếu RPC trả `false` thì 409 khi chuyến không còn `active`, còn lô cũ thì trả 200 không phát snapshot; broadcast chạy sau response bằng `after()` từ `next/server`; `start`/`finish` điều chỉnh cho retry-safe.

**Task 21 (thư viện tài xế)**
- `f3a36e5`: hàng đợi gán `seq` đơn điệu, xóa theo danh tính (`dropThrough`) thay vì theo số lượng; sender single-flight theo từng hàng đợi; chuẩn hóa fix (`toPositionInput`) và bỏ fix `accuracy > 100 m` ở máy tài xế; kết thúc chuyến an toàn hơn.
- `aa1c4b5`: Web Lock tự xin khi mở trang (chỉ một tab gửi vị trí); `AbortSignal.timeout` có phương án dự phòng bằng `AbortController`; hàng đợi đọc được định dạng mảng cũ.
- Ngưỡng heartbeat là 28 s (chu kỳ gọi `getCurrentPosition` 30 s).

**Task 22 (trang tài xế)**
- `f3a36e5`: kết thúc chuyến drain hàng đợi (≤ 60 giây); còn điểm chưa gửi thì hiện số điểm và cần bấm thêm để xác nhận.
- `aa1c4b5`: unmount giữa lúc kết thúc không gọi `finish`; hiển thị trạng thái khóa tab ("đang mở ở tab khác").
- Banner phiên đăng nhập hết hạn khi 401/403; cảnh báo khi server liên tục bỏ điểm (`serverIgnoring`) hoặc IndexedDB lỗi.

**Task 23 (trang người thân)** — `a05e57d`: trạng thái chuyến không bao giờ lùi (`lib/viewer/merge.ts`, `applySnapshot`) khi snapshot muộn đến từ Realtime/polling; ETA gắn nhãn "(ước tính)" khi mất tín hiệu.

**Task 24 (E2E)** — `95f9fcf`: kịch bản đổi sang các điểm dừng nhập thủ công cách nhau ~1,1 km (A, B, C dọc vĩ tuyến 10°, kinh độ 106,00 / 106,01 / 106,02) để phép chiếu GPS (giới hạn tốc độ hợp lý) và điều kiện tới nơi đều thỏa; đăng nhập qua trang xác nhận (bấm nút "Đăng nhập"). Test đọc link vẫn dùng fixture 6 điểm.

**Task 25 (Mapbox thật, deploy)** — `69721a0`: thêm `scripts/smoke-mapbox.ts` và cấu hình region trong `vercel.json`.

---

## Những điểm plan làm rõ hoặc bổ sung so với spec

Đây là những chỗ spec chưa nói hết. Cần chủ dự án xác nhận trước khi làm Task 9 và Task 21.

1. **Thêm cột `trip_progress.off_route_streak int`.** Spec yêu cầu "> 300 m trong ≥ 3 điểm liên tiếp" nên bộ đếm phải lưu qua các lô gửi.
2. **Ngữ nghĩa `next_stop_seq`:** khi đến điểm `s`, ta đặt `current_stop_seq = s` và `next_stop_seq = s + 1` ngay lúc đó (`null` nếu `s` là điểm cuối). Rời điểm chỉ đặt `current_stop_seq = null`. Kết quả giống quy tắc trong spec nhưng ETA luôn tính theo `next_stop_seq`. Lúc bắt đầu chuyến: `current = 0`, `next = 1`.
3. **Bỏ qua điểm dừng:** nếu tài xế không đi vào bán kính 300 m của điểm kế tiếp nhưng quãng đã đi trên tuyến vượt quá vị trí điểm đó hơn 1 000 m, điểm đó được coi là "Đã bỏ qua" và chuyển sang điểm sau. Không có quy tắc này thì timeline và ETA sẽ kẹt mãi.
4. **Tần suất gửi vị trí:** hiểu là *(≥ 5 giây **và** ≥ 50 m) **hoặc** ≥ 30 giây*. Ngoài ra cứ 30 giây gọi `getCurrentPosition` một lần làm nhịp tim, vì khi xe đứng yên `watchPosition` gần như không phát sự kiện.
5. **`stops.route_index`** = chỉ số toạ độ waypoint trên tuyến (`0`, rồi `legEndIndex[i-1]`). Đây chính là điểm Mapbox đã bắt vào đường, nên không cần tìm điểm gần nhất.
6. **Đăng nhập:** tắt đăng ký tự do trên Supabase và tạo sẵn user chủ chuyến. Server chỉ gửi magic link khi email nằm trong `OWNER_EMAILS`, và luôn trả cùng một thông báo để không lộ email nào hợp lệ. Link trong email dùng dạng `token_hash` (`/auth/confirm`) để mở được trên trình duyệt khác với nơi yêu cầu.
7. **Trang chi tiết chuyến** nằm ở `/trips/[id]`: link chia sẻ, copy, tạo lại token, mở trang tài xế.
8. **Broadcast** từ server gọi REST `POST {SUPABASE_URL}/realtime/v1/api/broadcast` (không cần giữ websocket trên serverless). Nếu broadcast lỗi chỉ ghi log; người xem vẫn có polling dự phòng.
9. **ETA từng điểm dừng** cho timeline ("Dự kiến HH:mm") được tính khi dựng snapshot cho người xem, dùng cùng hàm với `eta_next_at` và `eta_final_at`.

---

## Cấu trúc file

```
src/
  lib/
    types.ts                         LngLat, LatLng, ParsedStop
    geo.ts                           haversine, chiếu điểm lên đoạn, tìm đoạn gần nhất
    env.ts                           đọc biến môi trường
    http.ts                          helper trả JSON / lỗi cho API route
    labels.ts                        nhãn trạng thái chuyến
    share-token.ts                   sinh token 128-bit
    validation.ts                    schema Zod cho mọi input API
    api-types.ts                     kiểu response dùng chung client/server
    gmaps-link/
      types.ts                       ParseResult, ParseError, fail()
      latlng-name.ts                 nhận diện tên dạng "lat,lng"
      protobuf-geocode.ts            giải mã phần tử geocode
      parse-query.ts                 link dạng ?saddr&daddr&geocode
      parse-path.ts                  link dạng /maps/dir/.../data=
      parse.ts                       parseExpandedUrl (chọn parser, kiểm 2..25 điểm)
      expand.ts                      mở rộng link rút gọn (chống SSRF)
      index.ts                       resolveGoogleMapsLink + thông báo lỗi tiếng Việt
      __fixtures__/links.ts          URL fixture + 6 điểm kỳ vọng
    routing/
      types.ts                       RouteResult, RoutingProvider, RoutingError
      mapbox.ts                      buildRouteResult + MapboxRoutingProvider
      fake.ts                        FakeRoutingProvider (E2E)
      provider.ts                    getRoutingProvider()
      stop-index.ts                  stopRouteIndices()
      __fixtures__/mapbox-3stops.json
    progress/
      types.ts                       StopState, ProgressState, PositionInput, ngưỡng
      route-context.ts               mảng cộng dồn quãng đường/thời gian
      eta.ts                         computeStopEtas
      process-batch.ts               processBatch (mục 9 spec)
      test-helpers.ts                tuyến thẳng dùng cho test
    auth/
      owner.ts                       OWNER_EMAILS
      get-owner.ts                   lấy user chủ chuyến từ cookie
      trip-guard.ts                  kiểm quyền chủ chuyến cho API route
    supabase/
      server.ts  browser.ts  admin.ts  middleware.ts
    db/
      mappers.ts                     kiểu Row + chuyển đổi sang state (thuần)
      trips.ts                       truy vấn Supabase (server-only)
    trips/create.ts                  tạo chuyến: routing + insert
    trips/publish.ts                 dựng snapshot từ CSDL rồi broadcast
    realtime/
      channel.ts                     tên kênh, tên sự kiện
      broadcast.ts                   gửi snapshot qua REST
    viewer/
      snapshot.ts                    buildViewerSnapshot
      format.ts                      hhmm, kmText, durationText, signalText
      timeline.ts                    stopStatusText
    driver/
      sampler.ts  queue.ts  sender.ts  wake-lock.ts
  components/
    TripMap.tsx  TripMapLazy.tsx
  app/
    layout.tsx  globals.css  page.tsx
    login/page.tsx  login/LoginForm.tsx  login/actions.ts
    auth/confirm/route.ts
    trips/new/page.tsx  trips/new/NewTripForm.tsx
    trips/[id]/page.tsx  trips/[id]/ShareControls.tsx
    trips/[id]/drive/page.tsx  trips/[id]/drive/DriverConsole.tsx
    t/[token]/page.tsx  t/[token]/ViewerClient.tsx  t/[token]/FinishedSummary.tsx
    api/trips/parse/route.ts
    api/trips/route.ts
    api/trips/[id]/start/route.ts
    api/trips/[id]/finish/route.ts
    api/trips/[id]/share-token/route.ts
    api/trips/[id]/positions/route.ts
    api/t/[token]/route.ts
  middleware.ts
supabase/
  config.toml (sinh bởi CLI, sửa vài dòng)
  migrations/20261125000000_init.sql
  templates/magic_link.html
e2e/trip-flow.spec.ts
scripts/smoke-mapbox.ts
playwright.config.ts  vitest.config.ts  .env.example
```

Unit test đặt cạnh file nguồn (`*.test.ts`).

---

## Thứ tự và mốc

| Mốc | Task | Kết quả kiểm chứng được |
|---|---|---|
| A. Nền tảng | 1 | `npm run build` chạy được |
| B. Lõi thuần (TDD) | 2–10 | `npm test` xanh: đọc link fixture ra đúng 6 điểm, routing, progress, ETA |
| C. Dữ liệu + Auth | 11–13 | Đăng nhập magic link với Supabase local |
| D. API | 14–17 | Gọi được toàn bộ API mục 8 của spec |
| E. Giao diện | 18–23 | Tạo chuyến, trang tài xế, trang người thân chạy trên máy |
| F. Kiểm thử + Deploy | 24–25 | E2E xanh, chạy thật trên điện thoại |

---

### Task 1: Khởi tạo dự án

**Files:**
- Create: toàn bộ khung Next.js (do `create-next-app` sinh), `vitest.config.ts`, `.env.example`
- Modify: `package.json`, `.gitignore`

- [ ] **Step 1: Tạo app Next.js 15 ngay trong repo**

Repo hiện chỉ có `docs/`, và `create-next-app` cho phép thư mục có sẵn `docs`.

```bash
npx create-next-app@15 . --typescript --eslint --tailwind --app --src-dir --import-alias "@/*" --use-npm --yes
```

Expected: tạo `src/app/`, `package.json`, `tsconfig.json`, `.gitignore`.

- [ ] **Step 2: Cài thư viện**

```bash
npm i @supabase/supabase-js @supabase/ssr maplibre-gl zod@3 idb-keyval server-only
npm i -D vitest @playwright/test tsx supabase
npx playwright install chromium
```

- [ ] **Step 3: Thêm script**

```bash
npm pkg set scripts.test="vitest run" scripts.test:watch="vitest" scripts.typecheck="tsc --noEmit" scripts.e2e="playwright test" scripts.smoke:mapbox="tsx scripts/smoke-mapbox.ts"
```

- [ ] **Step 4: Tạo `vitest.config.ts`**

```ts
import { defineConfig } from 'vitest/config';
import { fileURLToPath } from 'node:url';

export default defineConfig({
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  test: { environment: 'node', include: ['src/**/*.test.ts'] },
});
```

- [ ] **Step 5: Tạo `.env.example` và cho phép commit nó**

`.env.example`:

```bash
NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=
MAPBOX_ACCESS_TOKEN=
OWNER_EMAILS=owner@example.com
NEXT_PUBLIC_APP_URL=http://localhost:3000
# Chỉ dùng khi chạy E2E / dev không có Mapbox
ROUTING_PROVIDER=
E2E_OWNER_EMAIL=owner@example.com
```

Thêm dòng sau vào cuối `.gitignore` (mặc định `create-next-app` bỏ qua `.env*`):

```
!.env.example
```

- [ ] **Step 6: Kiểm tra build**

Run: `npm run build`
Expected: `✓ Compiled successfully`, không lỗi.

- [ ] **Step 7: Commit**

```bash
git add -A
git commit -m "chore: scaffold Next.js 15 app with Vitest and Playwright"
```

---

### Task 2: Kiểu dùng chung và hình học

**Files:**
- Create: `src/lib/types.ts`, `src/lib/geo.ts`
- Test: `src/lib/geo.test.ts`

- [ ] **Step 1: Tạo `src/lib/types.ts`**

```ts
/** [lng, lat] – thứ tự GeoJSON */
export type LngLat = [number, number];

export interface LatLng {
  lat: number;
  lng: number;
}

export interface ParsedStop extends LatLng {
  name: string;
}
```

- [ ] **Step 2: Viết test thất bại `src/lib/geo.test.ts`**

```ts
import { describe, expect, it } from 'vitest';
import { haversineM, nearestSegment, projectOnSegment } from './geo';

describe('haversineM', () => {
  it('1 độ kinh ở xích đạo ≈ 111 195 m', () => {
    expect(haversineM({ lat: 0, lng: 0 }, { lat: 0, lng: 1 })).toBeCloseTo(111195, -1);
  });
  it('cùng điểm = 0', () => {
    expect(haversineM({ lat: 10, lng: 106 }, { lat: 10, lng: 106 })).toBe(0);
  });
});

describe('projectOnSegment', () => {
  it('điểm lệch 0.001° phía trên giữa đoạn', () => {
    const r = projectOnSegment({ lat: 0.001, lng: 0.5 }, [0, 0], [1, 0]);
    expect(r.t).toBeCloseTo(0.5, 6);
    expect(r.distanceM).toBeCloseTo(111.2, 0);
  });
  it('điểm nằm trước đầu đoạn bị kẹp t = 0', () => {
    const r = projectOnSegment({ lat: 0, lng: -0.1 }, [0, 0], [1, 0]);
    expect(r.t).toBe(0);
    expect(r.distanceM).toBeCloseTo(11119.5, -1);
  });
});

describe('nearestSegment', () => {
  const line: [number, number][] = [[0, 0], [1, 0], [2, 0]];
  it('tìm đúng đoạn gần nhất', () => {
    const r = nearestSegment({ lat: 0, lng: 1.5 }, line, 0, 10);
    expect(r.segIndex).toBe(1);
    expect(r.t).toBeCloseTo(0.5, 6);
  });
  it('chỉ tìm trong cửa sổ cho phép', () => {
    const r = nearestSegment({ lat: 0, lng: 1.5 }, line, 0, 0);
    expect(r.segIndex).toBe(0);
    expect(r.t).toBe(1);
  });
  it('kẹp cửa sổ ra ngoài biên', () => {
    const r = nearestSegment({ lat: 0, lng: 0.2 }, line, -20, 5000);
    expect(r.segIndex).toBe(0);
  });
});
```

- [ ] **Step 3: Chạy test, xác nhận thất bại**

Run: `npx vitest run src/lib/geo.test.ts`
Expected: FAIL — `Failed to resolve import "./geo"`.

- [ ] **Step 4: Viết `src/lib/geo.ts`**

```ts
import type { LatLng, LngLat } from './types';

const EARTH_R = 6_371_008.8;
const RAD = Math.PI / 180;

export function haversineM(a: LatLng, b: LatLng): number {
  const dLat = (b.lat - a.lat) * RAD;
  const dLng = (b.lng - a.lng) * RAD;
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(a.lat * RAD) * Math.cos(b.lat * RAD) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_R * Math.asin(Math.min(1, Math.sqrt(h)));
}

/**
 * Chiếu p lên đoạn a→b trong hệ phẳng cục bộ (equirectangular quanh p).
 * Sai số không đáng kể với đoạn ngắn (< vài km).
 */
export function projectOnSegment(p: LatLng, a: LngLat, b: LngLat): { t: number; distanceM: number } {
  const k = RAD * EARTH_R;
  const cos = Math.cos(p.lat * RAD);
  const ax = (a[0] - p.lng) * cos * k;
  const ay = (a[1] - p.lat) * k;
  const bx = (b[0] - p.lng) * cos * k;
  const by = (b[1] - p.lat) * k;
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy;
  let t = len2 === 0 ? 0 : -(ax * dx + ay * dy) / len2;
  t = Math.max(0, Math.min(1, t));
  return { t, distanceM: Math.hypot(ax + t * dx, ay + t * dy) };
}

export interface SegmentHit {
  segIndex: number;
  t: number;
  distanceM: number;
}

/** Tìm đoạn gần p nhất trong [from, to] (chỉ số đoạn, tự kẹp vào biên). */
export function nearestSegment(p: LatLng, geometry: LngLat[], from: number, to: number): SegmentHit {
  const last = geometry.length - 2;
  const lo = Math.max(0, Math.min(from, last));
  const hi = Math.max(lo, Math.min(to, last));
  let best: SegmentHit = { segIndex: lo, t: 0, distanceM: Number.POSITIVE_INFINITY };
  for (let i = lo; i <= hi; i++) {
    const r = projectOnSegment(p, geometry[i], geometry[i + 1]);
    if (r.distanceM < best.distanceM) best = { segIndex: i, ...r };
  }
  return best;
}
```

- [ ] **Step 5: Chạy test, xác nhận đạt**

Run: `npx vitest run src/lib/geo.test.ts`
Expected: PASS (7 tests).

- [ ] **Step 6: Commit**

```bash
git add src/lib/types.ts src/lib/geo.ts src/lib/geo.test.ts
git commit -m "feat: add geo helpers (haversine, segment projection)"
```

---

### Task 3: Giải mã phần tử `geocode` và tên dạng `lat,lng`

**Files:**
- Create: `src/lib/gmaps-link/types.ts`, `src/lib/gmaps-link/latlng-name.ts`, `src/lib/gmaps-link/protobuf-geocode.ts`, `src/lib/gmaps-link/__fixtures__/links.ts`
- Test: `src/lib/gmaps-link/protobuf-geocode.test.ts`, `src/lib/gmaps-link/latlng-name.test.ts`

- [ ] **Step 1: Tạo `src/lib/gmaps-link/types.ts`**

```ts
import type { ParsedStop } from '@/lib/types';

export type ParseErrorCode =
  | 'NOT_GOOGLE_MAPS'
  | 'EXPAND_FAILED'
  | 'UNSUPPORTED_FORMAT'
  | 'UNRESOLVED_STOPS'
  | 'TOO_FEW_STOPS'
  | 'TOO_MANY_STOPS';

export interface ParseError {
  code: ParseErrorCode;
  /** Tên các điểm không có toạ độ (chỉ với UNRESOLVED_STOPS) */
  stops?: string[];
}

export type ParseResult = { ok: true; stops: ParsedStop[] } | { ok: false; error: ParseError };

export function fail(code: ParseErrorCode, stops?: string[]): ParseResult {
  return { ok: false, error: stops ? { code, stops } : { code } };
}
```

- [ ] **Step 2: Tạo fixture `src/lib/gmaps-link/__fixtures__/links.ts`**

URL dưới đây là kết quả mở rộng thật của `https://maps.app.goo.gl/VwHYsgi3VkJEBJX4A` (lấy ngày 2026-11-25).

```ts
import type { ParsedStop } from '@/lib/types';

export const FIXTURE_SHORT_URL = 'https://maps.app.goo.gl/VwHYsgi3VkJEBJX4A';

export const FIXTURE_EXPANDED_URL =
  'https://maps.google.com/?geocode=FZdyngAdx1NiBinfc4kq0XF1MTHTDwRHL0_jaQ%3D%3D;FXLPpQAdzzxpBimPPLJ_AE10MTEStGpvuBBkOA%3D%3D;FVCeqQAd1FRyBimLSU5iAJl2MTEmSvVE7Uw7Gg%3D%3D;Ffn6rgAdc3t8Bg%3D%3D;FYRFtQAdyLOABilVi8HMf-1wMTF7GaauBeH2jg%3D%3D;FdQL1QAdI6N5BikhOZrNJt1uMTGSSZ1QwH4cOw%3D%3D&daddr=Tr%E1%BA%A1m+D%E1%BB%ABng+Ngh%E1%BB%89+FUTA,+Xu%C3%A2n+H%C3%B2a,+%C4%90%E1%BB%93ng+Nai++to:4584+GJ+Tr%E1%BA%A1m+D%E1%BB%ABng+ngh%E1%BB%89+TTC+V%C4%A9nh+H%E1%BA%A3o+-+Phan+Thi%E1%BA%BFt,+H%C3%A0m+Thu%E1%BA%ADn+B%E1%BA%AFc,+L%C3%A2m+%C4%90%E1%BB%93ng++to:11.4675130,108.8213630+to:%C4%90i%E1%BB%83m+d%E1%BB%ABng+Tr%E1%BA%A1i+C%C3%A1,+H%C3%B2a+S%C6%A1n,+Nam+Cam+Ranh,+Kh%C3%A1nh+H%C3%B2a+to:989+Quang+Trung,+An+B%C3%ACnh,+Gia+Lai&saddr=94+Ti%E1%BB%81n+C%E1%BA%A3ng,+R%E1%BA%A1ch+D%E1%BB%ABa,+H%E1%BB%93+Ch%C3%AD+Minh&dirflg=d&ftid=0x317571d12a8973df:0x69e34f2f47040fd3;0x316edd26cd9a3921:0x3b1c7ec0509d4992&lucs=,94231188,100821555,47071704,94218641,100849091,100838877,121816461,100798797,100848091,100849755&g_ep=CAISEjI2LjQ3LjEuMDIyMzQ3NTAzMBgAILq3CyphLDk0MjMxMTg4LDEwMDgyMTU1NSw0NzA3MTcwNCw5NDIxODY0MSwxMDA4NDkwOTEsMTAwODM4ODc3LDEyMTgxNjQ2MSwxMDA3OTg3OTcsMTAwODQ4MDkxLDEwMDg0OTc1NUICVk4%3D&skid=2bb62ed4-e8d3-48c4-a6a8-695b4201896e';

/** Các phần tử geocode đã URL-decode, theo thứ tự điểm */
export const FIXTURE_GEOCODE_ENTRIES = [
  'FZdyngAdx1NiBinfc4kq0XF1MTHTDwRHL0_jaQ==',
  'FXLPpQAdzzxpBimPPLJ_AE10MTEStGpvuBBkOA==',
  'FVCeqQAd1FRyBimLSU5iAJl2MTEmSvVE7Uw7Gg==',
  'Ffn6rgAdc3t8Bg==',
  'FYRFtQAdyLOABilVi8HMf-1wMTF7GaauBeH2jg==',
  'FdQL1QAdI6N5BikhOZrNJt1uMTGSSZ1QwH4cOw==',
];

export const EXPECTED_STOPS: ParsedStop[] = [
  { name: '94 Tiền Cảng, Rạch Dừa, Hồ Chí Minh', lat: 10.384023, lng: 107.107271 },
  { name: 'Trạm Dừng Nghỉ FUTA, Xuân Hòa, Đồng Nai', lat: 10.866546, lng: 107.560143 },
  {
    name: '4584 GJ Trạm Dừng nghỉ TTC Vĩnh Hảo - Phan Thiết, Hàm Thuận Bắc, Lâm Đồng',
    lat: 11.116112,
    lng: 108.156116,
  },
  { name: '11.4675130,108.8213630', lat: 11.467513, lng: 108.821363 },
  { name: 'Điểm dừng Trại Cá, Hòa Sơn, Nam Cam Ranh, Khánh Hòa', lat: 11.879812, lng: 109.097928 },
  { name: '989 Quang Trung, An Bình, Gia Lai', lat: 13.962196, lng: 108.634915 },
];

/** Link dạng path tự dựng: điểm 2 là ghim toạ độ nên không có cặp !1d/!2d */
export const FIXTURE_PATH_URL =
  'https://www.google.com/maps/dir/Ch%E1%BB%A3+B%E1%BA%BFn+Th%C3%A0nh/10.1,106.2/Nha+Trang/@11,107,8z/data=!4m14!4m13!1m5!1m1!1s0x1:0x2!2m2!1d106.698!2d10.772!1m0!1m5!1m1!1s0x3:0x4!2m2!1d109.19!2d12.24!3e0';
```

- [ ] **Step 3: Viết test thất bại `src/lib/gmaps-link/latlng-name.test.ts`**

```ts
import { describe, expect, it } from 'vitest';
import { parseLatLngName } from './latlng-name';

describe('parseLatLngName', () => {
  it('đọc "lat,lng"', () => {
    expect(parseLatLngName('11.4675130,108.8213630')).toEqual({ lat: 11.467513, lng: 108.821363 });
  });
  it('chấp nhận khoảng trắng và số âm', () => {
    expect(parseLatLngName(' -33.5 , 151.2 ')).toEqual({ lat: -33.5, lng: 151.2 });
  });
  it('từ chối tên địa điểm', () => {
    expect(parseLatLngName('989 Quang Trung, An Bình')).toBeNull();
  });
  it('từ chối toạ độ ngoài phạm vi', () => {
    expect(parseLatLngName('95,10')).toBeNull();
    expect(parseLatLngName('10,181')).toBeNull();
  });
});
```

- [ ] **Step 4: Viết test thất bại `src/lib/gmaps-link/protobuf-geocode.test.ts`**

```ts
import { describe, expect, it } from 'vitest';
import { decodeGeocodeEntry } from './protobuf-geocode';
import { EXPECTED_STOPS, FIXTURE_GEOCODE_ENTRIES } from './__fixtures__/links';

describe('decodeGeocodeEntry', () => {
  FIXTURE_GEOCODE_ENTRIES.forEach((entry, i) => {
    it(`giải mã đúng điểm #${i}`, () => {
      const r = decodeGeocodeEntry(entry);
      expect(r).not.toBeNull();
      expect(r!.lat).toBeCloseTo(EXPECTED_STOPS[i].lat, 6);
      expect(r!.lng).toBeCloseTo(EXPECTED_STOPS[i].lng, 6);
    });
  });

  it('bỏ khoảng trắng hai đầu và chấp nhận thiếu padding', () => {
    expect(decodeGeocodeEntry('  Ffn6rgAdc3t8Bg  ')).toEqual({ lat: 11.467513, lng: 108.821363 });
  });

  it('trả null với chuỗi rác', () => {
    expect(decodeGeocodeEntry('not base64 !!')).toBeNull();
    expect(decodeGeocodeEntry('AAAA')).toBeNull();
    expect(decodeGeocodeEntry('')).toBeNull();
  });
});
```

- [ ] **Step 5: Chạy test, xác nhận thất bại**

Run: `npx vitest run src/lib/gmaps-link`
Expected: FAIL — không resolve được `./latlng-name`, `./protobuf-geocode`.

- [ ] **Step 6: Viết `src/lib/gmaps-link/latlng-name.ts`**

```ts
import type { LatLng } from '@/lib/types';

const LATLNG_RE = /^\s*(-?\d{1,3}(?:\.\d+)?)\s*,\s*(-?\d{1,3}(?:\.\d+)?)\s*$/;

export function parseLatLngName(name: string): LatLng | null {
  const m = LATLNG_RE.exec(name);
  if (!m) return null;
  const lat = Number.parseFloat(m[1]);
  const lng = Number.parseFloat(m[2]);
  if (Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
  return { lat, lng };
}
```

- [ ] **Step 7: Viết `src/lib/gmaps-link/protobuf-geocode.ts`**

Mỗi phần tử là protobuf mã hoá base64url. Field 2 (wire type 5, fixed32) là lat×10⁶; field 3 (fixed32) là lng×10⁶. Các field khác (ví dụ field 5, 6 kiểu fixed64 chứa ftid) được bỏ qua.

```ts
import type { LatLng } from '@/lib/types';

function toBytes(entry: string): Uint8Array | null {
  let b64 = entry.trim().replace(/ /g, '+').replace(/-/g, '+').replace(/_/g, '/');
  if (!b64) return null;
  while (b64.length % 4) b64 += '=';
  try {
    return Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
  } catch {
    return null;
  }
}

export function decodeGeocodeEntry(entry: string): LatLng | null {
  const bytes = toBytes(entry);
  if (!bytes || bytes.length === 0) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let i = 0;
  let lat: number | null = null;
  let lng: number | null = null;

  const readVarint = (): number => {
    let shift = 0;
    let result = 0;
    while (i < bytes.length) {
      const b = bytes[i++];
      result += (b & 0x7f) * 2 ** shift;
      if ((b & 0x80) === 0) return result;
      shift += 7;
    }
    throw new Error('truncated varint');
  };

  try {
    while (i < bytes.length) {
      const key = readVarint();
      const field = Math.floor(key / 8);
      const wire = key % 8;
      if (wire === 5) {
        if (i + 4 > bytes.length) return null;
        const v = view.getInt32(i, true);
        i += 4;
        if (field === 2) lat = v / 1e6;
        else if (field === 3) lng = v / 1e6;
      } else if (wire === 0) {
        readVarint();
      } else if (wire === 1) {
        i += 8;
      } else if (wire === 2) {
        i += readVarint();
      } else {
        return null;
      }
    }
  } catch {
    return null;
  }
  if (i > bytes.length) return null;
  if (lat === null || lng === null || Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
  return { lat, lng };
}
```

- [ ] **Step 8: Chạy test, xác nhận đạt**

Run: `npx vitest run src/lib/gmaps-link`
Expected: PASS (4 + 8 tests).

- [ ] **Step 9: Commit**

```bash
git add src/lib/gmaps-link
git commit -m "feat(gmaps-link): decode geocode protobuf entries and lat,lng names"
```

---

### Task 4: Đọc link đã mở rộng (dạng query và dạng path)

**Files:**
- Create: `src/lib/gmaps-link/parse-query.ts`, `src/lib/gmaps-link/parse-path.ts`, `src/lib/gmaps-link/parse.ts`
- Test: `src/lib/gmaps-link/parse.test.ts`

- [ ] **Step 1: Viết test thất bại `src/lib/gmaps-link/parse.test.ts`**

```ts
import { describe, expect, it } from 'vitest';
import { parseExpandedUrl } from './parse';
import { EXPECTED_STOPS, FIXTURE_EXPANDED_URL, FIXTURE_PATH_URL } from './__fixtures__/links';

describe('parseExpandedUrl – dạng query (fixture bắt buộc)', () => {
  it('trả đúng 6 điểm, đúng tên và toạ độ', () => {
    const r = parseExpandedUrl(FIXTURE_EXPANDED_URL);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.stops).toHaveLength(6);
    r.stops.forEach((s, i) => {
      expect(s.name).toBe(EXPECTED_STOPS[i].name);
      expect(s.lat).toBeCloseTo(EXPECTED_STOPS[i].lat, 6);
      expect(s.lng).toBeCloseTo(EXPECTED_STOPS[i].lng, 6);
    });
  });

  it('không có geocode nhưng mọi điểm là lat,lng thì vẫn đọc được', () => {
    const r = parseExpandedUrl('https://maps.google.com/?saddr=10.1,106.1&daddr=10.2,106.2+to:10.3,106.3');
    expect(r).toEqual({
      ok: true,
      stops: [
        { name: '10.1,106.1', lat: 10.1, lng: 106.1 },
        { name: '10.2,106.2', lat: 10.2, lng: 106.2 },
        { name: '10.3,106.3', lat: 10.3, lng: 106.3 },
      ],
    });
  });

  it('thiếu toạ độ → UNRESOLVED_STOPS kèm tên điểm thiếu', () => {
    const r = parseExpandedUrl('https://maps.google.com/?saddr=A&daddr=10.2,106.2');
    expect(r).toEqual({ ok: false, error: { code: 'UNRESOLVED_STOPS', stops: ['A'] } });
  });

  it('số phần tử geocode khác số điểm → UNRESOLVED_STOPS', () => {
    const r = parseExpandedUrl(
      'https://maps.google.com/?saddr=A&daddr=B&geocode=Ffn6rgAdc3t8Bg%3D%3D',
    );
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.code).toBe('UNRESOLVED_STOPS');
  });
});

describe('parseExpandedUrl – dạng path', () => {
  it('gán toạ độ !1d/!2d theo thứ tự cho các điểm có tên', () => {
    const r = parseExpandedUrl(FIXTURE_PATH_URL);
    expect(r).toEqual({
      ok: true,
      stops: [
        { name: 'Chợ Bến Thành', lat: 10.772, lng: 106.698 },
        { name: '10.1,106.2', lat: 10.1, lng: 106.2 },
        { name: 'Nha Trang', lat: 12.24, lng: 109.19 },
      ],
    });
  });

  it('thiếu cặp toạ độ → UNRESOLVED_STOPS', () => {
    const r = parseExpandedUrl('https://www.google.com/maps/dir/A/B/data=!4m2!1d106!2d10');
    expect(r).toEqual({ ok: false, error: { code: 'UNRESOLVED_STOPS', stops: ['A', 'B'] } });
  });
});

describe('parseExpandedUrl – lỗi', () => {
  it('host lạ', () => {
    expect(parseExpandedUrl('https://evil.example.com/maps/dir/A/B')).toEqual({
      ok: false,
      error: { code: 'NOT_GOOGLE_MAPS' },
    });
  });
  it('không phải URL', () => {
    expect(parseExpandedUrl('xin chào')).toEqual({ ok: false, error: { code: 'NOT_GOOGLE_MAPS' } });
  });
  it('link Google Maps không phải chỉ đường', () => {
    expect(parseExpandedUrl('https://www.google.com/maps/place/Hanoi')).toEqual({
      ok: false,
      error: { code: 'UNSUPPORTED_FORMAT' },
    });
  });
  it('ít hơn 2 điểm', () => {
    const r = parseExpandedUrl('https://www.google.com/maps/dir/10.1,106.1/');
    expect(r).toEqual({ ok: false, error: { code: 'TOO_FEW_STOPS' } });
  });
  it('nhiều hơn 25 điểm', () => {
    const pts = Array.from({ length: 26 }, (_, i) => `10.${i + 10},106.1`).join('/');
    const r = parseExpandedUrl(`https://www.google.com/maps/dir/${pts}`);
    expect(r).toEqual({ ok: false, error: { code: 'TOO_MANY_STOPS' } });
  });
});
```

- [ ] **Step 2: Chạy test, xác nhận thất bại**

Run: `npx vitest run src/lib/gmaps-link/parse.test.ts`
Expected: FAIL — không resolve được `./parse`.

- [ ] **Step 3: Viết `src/lib/gmaps-link/parse-query.ts`**

```ts
import type { ParsedStop } from '@/lib/types';
import { decodeGeocodeEntry } from './protobuf-geocode';
import { parseLatLngName } from './latlng-name';
import { fail, type ParseResult } from './types';

/** Đọc tham số thô (không đổi '+' thành khoảng trắng – base64 có thể chứa '+'). */
function readRawParam(search: string, key: string): string | null {
  for (const part of search.replace(/^\?/, '').split('&')) {
    const eq = part.indexOf('=');
    const k = eq < 0 ? part : part.slice(0, eq);
    if (k === key) {
      try {
        return decodeURIComponent(eq < 0 ? '' : part.slice(eq + 1));
      } catch {
        return null;
      }
    }
  }
  return null;
}

export function parseQueryUrl(url: URL): ParseResult {
  const saddr = url.searchParams.get('saddr')?.trim();
  const daddr = url.searchParams.get('daddr');
  if (!saddr || !daddr) return fail('UNSUPPORTED_FORMAT');

  const names = [saddr, ...daddr.split(/\s+to:/)].map((s) => s.trim()).filter(Boolean);
  const rawGeocode = readRawParam(url.search, 'geocode');
  const codes = rawGeocode === null ? [] : rawGeocode.split(';');

  if (rawGeocode !== null && codes.length !== names.length) {
    return fail('UNRESOLVED_STOPS', names.filter((n) => !parseLatLngName(n)));
  }

  const stops: ParsedStop[] = [];
  const missing: string[] = [];
  names.forEach((name, i) => {
    const coord = parseLatLngName(name) ?? (codes[i] ? decodeGeocodeEntry(codes[i]) : null);
    if (coord) stops.push({ name, ...coord });
    else missing.push(name);
  });
  if (missing.length) return fail('UNRESOLVED_STOPS', missing);
  return { ok: true, stops };
}
```

- [ ] **Step 4: Viết `src/lib/gmaps-link/parse-path.ts`**

Trong link dạng path, mỗi điểm có tên mang một cặp `!1d<lng>!2d<lat>` trong `data=`, còn điểm ghim dạng `lat,lng` thì không (`!1m0`). Vì vậy toạ độ được gán theo thứ tự cho các điểm *không* phải `lat,lng`.

```ts
import { parseLatLngName } from './latlng-name';
import { fail, type ParseResult } from './types';

export function parsePathUrl(url: URL): ParseResult {
  const parts = url.pathname.split('/');
  const dirIdx = parts.indexOf('dir');
  if (dirIdx < 0) return fail('UNSUPPORTED_FORMAT');

  const names: string[] = [];
  let data = '';
  for (const seg of parts.slice(dirIdx + 1)) {
    if (seg.startsWith('@')) continue;
    if (seg.startsWith('data=')) {
      data = seg;
      continue;
    }
    let name: string;
    try {
      name = decodeURIComponent(seg.replace(/\+/g, ' ')).trim();
    } catch {
      return fail('UNSUPPORTED_FORMAT');
    }
    if (name) names.push(name);
  }

  const coords = [...data.matchAll(/!1d(-?\d+(?:\.\d+)?)!2d(-?\d+(?:\.\d+)?)/g)].map((m) => ({
    lng: Number(m[1]),
    lat: Number(m[2]),
  }));
  const needCoords = names.filter((n) => !parseLatLngName(n));
  if (coords.length !== needCoords.length) return fail('UNRESOLVED_STOPS', needCoords);

  let k = 0;
  const stops = names.map((name) => {
    const c = parseLatLngName(name) ?? coords[k++];
    return { name, lat: c.lat, lng: c.lng };
  });
  return { ok: true, stops };
}
```

- [ ] **Step 5: Viết `src/lib/gmaps-link/parse.ts`**

```ts
import { parsePathUrl } from './parse-path';
import { parseQueryUrl } from './parse-query';
import { fail, type ParseResult } from './types';

export const GOOGLE_HOSTS = new Set(['maps.google.com', 'www.google.com', 'google.com']);
export const MIN_STOPS = 2;
export const MAX_STOPS = 25;

export function parseExpandedUrl(input: string): ParseResult {
  let url: URL;
  try {
    url = new URL(input.trim());
  } catch {
    return fail('NOT_GOOGLE_MAPS');
  }
  if (!GOOGLE_HOSTS.has(url.hostname)) return fail('NOT_GOOGLE_MAPS');

  const r = url.pathname.startsWith('/maps/dir')
    ? parsePathUrl(url)
    : url.searchParams.has('daddr')
      ? parseQueryUrl(url)
      : fail('UNSUPPORTED_FORMAT');
  if (!r.ok) return r;
  if (r.stops.length < MIN_STOPS) return fail('TOO_FEW_STOPS');
  if (r.stops.length > MAX_STOPS) return fail('TOO_MANY_STOPS');
  return r;
}
```

- [ ] **Step 6: Chạy test, xác nhận đạt**

Run: `npx vitest run src/lib/gmaps-link`
Expected: PASS toàn bộ.

- [ ] **Step 7: Commit**

```bash
git add src/lib/gmaps-link
git commit -m "feat(gmaps-link): parse expanded Google Maps direction links (query and path forms)"
```

---

### Task 5: Mở rộng link rút gọn (chống SSRF) và hàm tổng hợp

**Files:**
- Create: `src/lib/gmaps-link/expand.ts`, `src/lib/gmaps-link/index.ts`
- Test: `src/lib/gmaps-link/expand.test.ts`

- [ ] **Step 1: Viết test thất bại `src/lib/gmaps-link/expand.test.ts`**

```ts
import { describe, expect, it, vi } from 'vitest';
import { expandLink, LinkError } from './expand';
import { resolveGoogleMapsLink } from './index';
import { FIXTURE_EXPANDED_URL, FIXTURE_SHORT_URL } from './__fixtures__/links';

const redirect = (location: string) =>
  new Response(null, { status: 302, headers: { location } });

describe('expandLink', () => {
  it('đi theo redirect tới link Google Maps đầy đủ, không gọi mạng thật', async () => {
    const fetchImpl = vi.fn(async () => redirect(FIXTURE_EXPANDED_URL));
    await expect(expandLink(FIXTURE_SHORT_URL, fetchImpl as unknown as typeof fetch)).resolves.toBe(
      new URL(FIXTURE_EXPANDED_URL).toString(),
    );
    expect(fetchImpl).toHaveBeenCalledWith(FIXTURE_SHORT_URL, { redirect: 'manual' });
  });

  it('link đầy đủ thì trả luôn, không fetch', async () => {
    const fetchImpl = vi.fn();
    await expandLink(FIXTURE_EXPANDED_URL, fetchImpl as unknown as typeof fetch);
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('từ chối host lạ ngay từ đầu', async () => {
    const fetchImpl = vi.fn();
    await expect(expandLink('http://169.254.169.254/latest', fetchImpl as unknown as typeof fetch)).rejects.toEqual(
      new LinkError('NOT_GOOGLE_MAPS'),
    );
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('từ chối redirect sang host lạ mà không fetch host đó', async () => {
    const fetchImpl = vi.fn(async () => redirect('http://127.0.0.1:8080/admin'));
    await expect(expandLink(FIXTURE_SHORT_URL, fetchImpl as unknown as typeof fetch)).rejects.toEqual(
      new LinkError('NOT_GOOGLE_MAPS'),
    );
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it('dừng sau 5 lần redirect', async () => {
    const fetchImpl = vi.fn(async () => redirect('https://goo.gl/loop'));
    await expect(expandLink('https://goo.gl/loop', fetchImpl as unknown as typeof fetch)).rejects.toEqual(
      new LinkError('EXPAND_FAILED'),
    );
    expect(fetchImpl).toHaveBeenCalledTimes(5);
  });

  it('không phải 3xx → EXPAND_FAILED', async () => {
    const fetchImpl = vi.fn(async () => new Response('x', { status: 200 }));
    await expect(expandLink(FIXTURE_SHORT_URL, fetchImpl as unknown as typeof fetch)).rejects.toEqual(
      new LinkError('EXPAND_FAILED'),
    );
  });
});

describe('resolveGoogleMapsLink', () => {
  it('link rút gọn fixture → 6 điểm', async () => {
    const fetchImpl = vi.fn(async () => redirect(FIXTURE_EXPANDED_URL));
    const r = await resolveGoogleMapsLink(FIXTURE_SHORT_URL, fetchImpl as unknown as typeof fetch);
    expect(r.ok && r.stops.length).toBe(6);
  });

  it('lỗi mở rộng được chuyển thành ParseResult', async () => {
    const fetchImpl = vi.fn(async () => {
      throw new Error('network');
    });
    const r = await resolveGoogleMapsLink(FIXTURE_SHORT_URL, fetchImpl as unknown as typeof fetch);
    expect(r).toEqual({ ok: false, error: { code: 'EXPAND_FAILED' } });
  });
});
```

- [ ] **Step 2: Chạy test, xác nhận thất bại**

Run: `npx vitest run src/lib/gmaps-link/expand.test.ts`
Expected: FAIL — không resolve được `./expand`.

- [ ] **Step 3: Viết `src/lib/gmaps-link/expand.ts`**

```ts
import { GOOGLE_HOSTS } from './parse';

export const SHORT_HOSTS = new Set(['maps.app.goo.gl', 'goo.gl']);
const MAX_HOPS = 5;

export class LinkError extends Error {
  constructor(public readonly code: 'NOT_GOOGLE_MAPS' | 'EXPAND_FAILED') {
    super(code);
    this.name = 'LinkError';
  }
}

/**
 * Trả về URL Google Maps đầy đủ. Chỉ fetch host rút gọn trong danh sách cho phép,
 * không tự theo redirect, và kiểm host trước mỗi lần fetch (chống SSRF).
 */
export async function expandLink(input: string, fetchImpl: typeof fetch = fetch): Promise<string> {
  let url: URL;
  try {
    url = new URL(input.trim());
  } catch {
    throw new LinkError('NOT_GOOGLE_MAPS');
  }

  for (let hop = 0; ; hop++) {
    if (url.protocol !== 'https:' && url.protocol !== 'http:') throw new LinkError('NOT_GOOGLE_MAPS');
    if (GOOGLE_HOSTS.has(url.hostname)) return url.toString();
    if (!SHORT_HOSTS.has(url.hostname)) throw new LinkError('NOT_GOOGLE_MAPS');
    if (hop >= MAX_HOPS) throw new LinkError('EXPAND_FAILED');

    let res: Response;
    try {
      res = await fetchImpl(url.toString(), { redirect: 'manual' });
    } catch {
      throw new LinkError('EXPAND_FAILED');
    }
    const location = res.headers.get('location');
    if (res.status < 300 || res.status >= 400 || !location) throw new LinkError('EXPAND_FAILED');
    url = new URL(location, url);
  }
}
```

- [ ] **Step 4: Viết `src/lib/gmaps-link/index.ts`**

```ts
import { expandLink, LinkError } from './expand';
import { parseExpandedUrl } from './parse';
import { fail, type ParseErrorCode, type ParseResult } from './types';

export type { ParseResult, ParseError, ParseErrorCode } from './types';

export async function resolveGoogleMapsLink(input: string, fetchImpl: typeof fetch = fetch): Promise<ParseResult> {
  try {
    const expanded = await expandLink(input, fetchImpl);
    return parseExpandedUrl(expanded);
  } catch (e) {
    if (e instanceof LinkError) return fail(e.code);
    throw e;
  }
}

export const PARSE_ERROR_MESSAGES: Record<ParseErrorCode, string> = {
  NOT_GOOGLE_MAPS: 'Đây không phải link chỉ đường Google Maps.',
  EXPAND_FAILED: 'Không mở được link rút gọn. Hãy thử dán link đầy đủ hoặc nhập điểm thủ công.',
  UNSUPPORTED_FORMAT: 'Không đọc được link này. Hãy nhập điểm thủ công.',
  UNRESOLVED_STOPS: 'Một số điểm không có toạ độ, hãy nhập toạ độ thủ công:',
  TOO_FEW_STOPS: 'Lộ trình cần ít nhất 2 điểm.',
  TOO_MANY_STOPS: 'Lộ trình tối đa 25 điểm.',
};
```

- [ ] **Step 5: Chạy test, xác nhận đạt**

Run: `npx vitest run src/lib/gmaps-link`
Expected: PASS toàn bộ.

- [ ] **Step 6: Commit**

```bash
git add src/lib/gmaps-link
git commit -m "feat(gmaps-link): expand short links with host allowlist and resolve to stops"
```

---

### Task 6: RoutingProvider — Mapbox, bản giả cho E2E, chỉ số điểm dừng

**Files:**
- Create: `src/lib/routing/types.ts`, `src/lib/routing/mapbox.ts`, `src/lib/routing/fake.ts`, `src/lib/routing/provider.ts`, `src/lib/routing/stop-index.ts`, `src/lib/routing/__fixtures__/mapbox-3stops.json`
- Test: `src/lib/routing/mapbox.test.ts`, `src/lib/routing/fake.test.ts`

- [ ] **Step 1: Tạo `src/lib/routing/types.ts`**

```ts
import type { LatLng, LngLat } from '@/lib/types';

export interface RouteResult {
  /** [lng, lat] toàn tuyến */
  geometry: LngLat[];
  /** độ dài từng đoạn giữa 2 toạ độ liên tiếp (length = geometry.length - 1) */
  segDistanceM: number[];
  segDurationS: number[];
  /** null = không có dữ liệu */
  segMaxspeedKmh: (number | null)[];
  /** chỉ số toạ độ kết thúc mỗi chặng (stop i → i+1) */
  legEndIndex: number[];
  totalDistanceM: number;
  totalDurationS: number;
}

export interface RoutingProvider {
  route(stops: LatLng[]): Promise<RouteResult>;
}

export class RoutingError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'RoutingError';
  }
}
```

- [ ] **Step 2: Tạo fixture `src/lib/routing/__fixtures__/mapbox-3stops.json`**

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
          }
        },
        {
          "annotation": {
            "distance": [1095.1],
            "duration": [55],
            "maxspeed": [{ "speed": 30, "unit": "mph" }]
          }
        }
      ]
    }
  ]
}
```

- [ ] **Step 3: Viết test thất bại `src/lib/routing/mapbox.test.ts`**

```ts
import { describe, expect, it, vi } from 'vitest';
import fixture from './__fixtures__/mapbox-3stops.json';
import { buildRouteResult, MapboxRoutingProvider, toKmh, type MapboxDirectionsResponse } from './mapbox';
import { RoutingError } from './types';
import { stopRouteIndices } from './stop-index';

const res = fixture as unknown as MapboxDirectionsResponse;

describe('toKmh', () => {
  it('quy đổi các dạng maxspeed', () => {
    expect(toKmh({ speed: 50, unit: 'km/h' })).toBe(50);
    expect(toKmh({ speed: 30, unit: 'mph' })).toBe(48);
    expect(toKmh({ unknown: true })).toBeNull();
    expect(toKmh({ none: true })).toBeNull();
    expect(toKmh(undefined)).toBeNull();
  });
});

describe('buildRouteResult', () => {
  it('ghép annotation các leg thành mảng toàn tuyến', () => {
    const r = buildRouteResult(res);
    expect(r.geometry).toHaveLength(4);
    expect(r.segDistanceM).toEqual([1095.1, 1095.1, 1095.1]);
    expect(r.segDurationS).toEqual([60, 60, 55]);
    expect(r.segMaxspeedKmh).toEqual([50, null, 48]);
    expect(r.legEndIndex).toEqual([2, 3]);
    expect(r.totalDistanceM).toBe(3285.3);
    expect(r.totalDurationS).toBe(175);
  });

  it('code khác Ok → RoutingError', () => {
    expect(() => buildRouteResult({ code: 'NoRoute', message: 'No route found' })).toThrow(RoutingError);
  });

  it('số annotation không khớp geometry → RoutingError', () => {
    const bad = structuredClone(res);
    bad.routes![0].geometry.coordinates.push([106.04, 10]);
    expect(() => buildRouteResult(bad)).toThrow(RoutingError);
  });
});

describe('stopRouteIndices', () => {
  it('điểm đầu = 0, các điểm sau = legEndIndex', () => {
    expect(stopRouteIndices(buildRouteResult(res))).toEqual([0, 2, 3]);
  });
});

describe('MapboxRoutingProvider', () => {
  it('gọi đúng URL và trả RouteResult', async () => {
    const fetchImpl = vi.fn(async () => Response.json(fixture));
    const p = new MapboxRoutingProvider('tok', fetchImpl as unknown as typeof fetch);
    const r = await p.route([
      { lat: 10, lng: 106 },
      { lat: 10, lng: 106.02 },
      { lat: 10, lng: 106.03 },
    ]);
    expect(r.legEndIndex).toEqual([2, 3]);
    const url = new URL((fetchImpl.mock.calls[0] as unknown as [string])[0]);
    expect(url.pathname).toBe(
      '/directions/v5/mapbox/driving/106.000000,10.000000;106.020000,10.000000;106.030000,10.000000',
    );
    expect(url.searchParams.get('geometries')).toBe('geojson');
    expect(url.searchParams.get('overview')).toBe('full');
    expect(url.searchParams.get('annotations')).toBe('maxspeed,duration,distance');
    expect(url.searchParams.get('access_token')).toBe('tok');
  });

  it('HTTP lỗi → RoutingError', async () => {
    const fetchImpl = vi.fn(async () => Response.json({ message: 'Not Authorized' }, { status: 401 }));
    const p = new MapboxRoutingProvider('bad', fetchImpl as unknown as typeof fetch);
    await expect(p.route([{ lat: 10, lng: 106 }, { lat: 10, lng: 107 }])).rejects.toThrow('Not Authorized');
  });
});
```

- [ ] **Step 4: Viết test thất bại `src/lib/routing/fake.test.ts`**

```ts
import { describe, expect, it } from 'vitest';
import { FakeRoutingProvider } from './fake';

describe('FakeRoutingProvider', () => {
  it('tạo tuyến thẳng 10 đoạn mỗi chặng, đúng bất biến của RouteResult', async () => {
    const r = await new FakeRoutingProvider().route([
      { lat: 10, lng: 106 },
      { lat: 10, lng: 106.1 },
      { lat: 10.1, lng: 106.1 },
    ]);
    expect(r.geometry).toHaveLength(21);
    expect(r.segDistanceM).toHaveLength(20);
    expect(r.segDurationS).toHaveLength(20);
    expect(r.segMaxspeedKmh.every((v) => v === null)).toBe(true);
    expect(r.legEndIndex).toEqual([10, 20]);
    expect(r.geometry[10]).toEqual([106.1, 10]);
    expect(r.totalDistanceM).toBeCloseTo(r.segDistanceM.reduce((a, b) => a + b, 0), 6);
  });
});
```

- [ ] **Step 5: Chạy test, xác nhận thất bại**

Run: `npx vitest run src/lib/routing`
Expected: FAIL — không resolve được `./mapbox`, `./fake`.

- [ ] **Step 6: Viết `src/lib/routing/mapbox.ts`**

```ts
import type { LatLng, LngLat } from '@/lib/types';
import { RoutingError, type RouteResult, type RoutingProvider } from './types';

interface MapboxMaxspeed {
  speed?: number;
  unit?: 'km/h' | 'mph';
  unknown?: boolean;
  none?: boolean;
}

interface MapboxLeg {
  annotation?: { distance: number[]; duration: number[]; maxspeed?: MapboxMaxspeed[] };
}

export interface MapboxDirectionsResponse {
  code: string;
  message?: string;
  routes?: {
    distance: number;
    duration: number;
    geometry: { coordinates: LngLat[] };
    legs: MapboxLeg[];
  }[];
}

export function toKmh(m: MapboxMaxspeed | undefined): number | null {
  if (!m || m.unknown || m.none || typeof m.speed !== 'number') return null;
  return m.unit === 'mph' ? Math.round(m.speed * 1.609344) : m.speed;
}

export function buildRouteResult(res: MapboxDirectionsResponse): RouteResult {
  if (res.code !== 'Ok' || !res.routes?.length) {
    throw new RoutingError(res.message ?? `Mapbox trả về ${res.code}`);
  }
  const route = res.routes[0];
  const segDistanceM: number[] = [];
  const segDurationS: number[] = [];
  const segMaxspeedKmh: (number | null)[] = [];
  const legEndIndex: number[] = [];

  for (const leg of route.legs) {
    const a = leg.annotation;
    if (!a || a.distance.length !== a.duration.length) throw new RoutingError('Mapbox thiếu annotation');
    segDistanceM.push(...a.distance);
    segDurationS.push(...a.duration);
    for (let i = 0; i < a.distance.length; i++) segMaxspeedKmh.push(toKmh(a.maxspeed?.[i]));
    legEndIndex.push(segDistanceM.length);
  }

  const geometry = route.geometry.coordinates;
  if (geometry.length !== segDistanceM.length + 1) {
    throw new RoutingError(
      `Số toạ độ (${geometry.length}) không khớp số đoạn annotation (${segDistanceM.length})`,
    );
  }
  return {
    geometry,
    segDistanceM,
    segDurationS,
    segMaxspeedKmh,
    legEndIndex,
    totalDistanceM: route.distance,
    totalDurationS: route.duration,
  };
}

export class MapboxRoutingProvider implements RoutingProvider {
  constructor(
    private readonly token: string,
    private readonly fetchImpl: typeof fetch = fetch,
  ) {}

  async route(stops: LatLng[]): Promise<RouteResult> {
    const coords = stops.map((s) => `${s.lng.toFixed(6)},${s.lat.toFixed(6)}`).join(';');
    const qs = new URLSearchParams({
      geometries: 'geojson',
      overview: 'full',
      annotations: 'maxspeed,duration,distance',
      access_token: this.token,
    });
    let res: Response;
    try {
      res = await this.fetchImpl(`https://api.mapbox.com/directions/v5/mapbox/driving/${coords}?${qs}`);
    } catch {
      throw new RoutingError('Không kết nối được Mapbox');
    }
    const json = (await res.json().catch(() => ({ code: 'InvalidResponse' }))) as MapboxDirectionsResponse;
    if (!res.ok) throw new RoutingError(json.message ?? `Mapbox HTTP ${res.status}`);
    return buildRouteResult(json);
  }
}
```

- [ ] **Step 7: Viết `src/lib/routing/fake.ts`**

```ts
import { haversineM } from '@/lib/geo';
import type { LatLng, LngLat } from '@/lib/types';
import type { RouteResult, RoutingProvider } from './types';

const STEPS_PER_LEG = 10;
const SPEED_MPS = 60 / 3.6;

/** Tuyến thẳng giữa các điểm, 60 km/h. Chỉ dùng cho E2E và dev không có Mapbox. */
export class FakeRoutingProvider implements RoutingProvider {
  async route(stops: LatLng[]): Promise<RouteResult> {
    const geometry: LngLat[] = [[stops[0].lng, stops[0].lat]];
    const legEndIndex: number[] = [];
    for (let s = 1; s < stops.length; s++) {
      const a = stops[s - 1];
      const b = stops[s];
      for (let k = 1; k <= STEPS_PER_LEG; k++) {
        const f = k / STEPS_PER_LEG;
        geometry.push([a.lng + (b.lng - a.lng) * f, a.lat + (b.lat - a.lat) * f]);
      }
      legEndIndex.push(geometry.length - 1);
    }
    const segDistanceM = geometry
      .slice(1)
      .map((c, i) => haversineM({ lat: geometry[i][1], lng: geometry[i][0] }, { lat: c[1], lng: c[0] }));
    const segDurationS = segDistanceM.map((d) => d / SPEED_MPS);
    return {
      geometry,
      segDistanceM,
      segDurationS,
      segMaxspeedKmh: segDistanceM.map(() => null),
      legEndIndex,
      totalDistanceM: segDistanceM.reduce((x, y) => x + y, 0),
      totalDurationS: segDurationS.reduce((x, y) => x + y, 0),
    };
  }
}
```

- [ ] **Step 8: Viết `src/lib/routing/stop-index.ts` và `src/lib/routing/provider.ts`**

`src/lib/routing/stop-index.ts`:

```ts
import type { RouteResult } from './types';

/** Chỉ số toạ độ trên tuyến của từng điểm dừng (waypoint đã được Mapbox bắt vào đường). */
export function stopRouteIndices(route: RouteResult): number[] {
  return [0, ...route.legEndIndex];
}
```

`src/lib/routing/provider.ts`:

```ts
import { FakeRoutingProvider } from './fake';
import { MapboxRoutingProvider } from './mapbox';
import type { RoutingProvider } from './types';

export function getRoutingProvider(): RoutingProvider {
  if (process.env.ROUTING_PROVIDER === 'fake') return new FakeRoutingProvider();
  const token = process.env.MAPBOX_ACCESS_TOKEN;
  if (!token) throw new Error('Thiếu biến môi trường MAPBOX_ACCESS_TOKEN');
  return new MapboxRoutingProvider(token);
}
```

- [ ] **Step 9: Chạy test, xác nhận đạt**

Run: `npx vitest run src/lib/routing`
Expected: PASS toàn bộ.

- [ ] **Step 10: Commit**

```bash
git add src/lib/routing
git commit -m "feat(routing): add RoutingProvider with Mapbox and fake implementations"
```

---

### Task 7: Route context (quãng đường và thời gian cộng dồn)

**Files:**
- Create: `src/lib/progress/types.ts`, `src/lib/progress/route-context.ts`, `src/lib/progress/test-helpers.ts`
- Test: `src/lib/progress/route-context.test.ts`

- [ ] **Step 1: Tạo `src/lib/progress/types.ts`** (test-helpers và mọi task sau dùng kiểu này)

```ts
export interface StopState {
  seq: number;
  lat: number;
  lng: number;
  plannedDwellMin: number;
  routeIndex: number;
  arrivedAt: string | null;
  departedAt: string | null;
}

export interface ProgressState {
  lat: number | null;
  lng: number | null;
  speedKmh: number | null;
  heading: number | null;
  lastFixAt: string | null;
  distanceDoneM: number;
  currentStopSeq: number | null;
  nextStopSeq: number | null;
  offRoute: boolean;
  offRouteStreak: number;
  etaNextAt: string | null;
  etaFinalAt: string | null;
}

export interface PositionInput {
  lat: number;
  lng: number;
  speedMps: number | null;
  heading: number | null;
  accuracyM: number | null;
  recordedAt: string;
}

export interface AcceptedPosition {
  lat: number;
  lng: number;
  speedKmh: number | null;
  heading: number | null;
  accuracyM: number | null;
  recordedAt: string;
}

export interface BatchResult {
  state: ProgressState;
  stops: StopState[];
  accepted: AcceptedPosition[];
  changedStopSeqs: number[];
}

export const THRESHOLDS = {
  maxAccuracyM: 100,
  offRouteM: 300,
  backOnRouteM: 150,
  offRouteStreak: 3,
  arriveM: 300,
  departM: 400,
  skipPastM: 1000,
  windowBack: 20,
  windowAhead: 2000,
} as const;

/** Trạng thái ngay khi bấm "Bắt đầu chuyến": đang ở điểm 0, điểm kế tiếp là 1. */
export function initialProgress(): ProgressState {
  return {
    lat: null,
    lng: null,
    speedKmh: null,
    heading: null,
    lastFixAt: null,
    distanceDoneM: 0,
    currentStopSeq: 0,
    nextStopSeq: 1,
    offRoute: false,
    offRouteStreak: 0,
    etaNextAt: null,
    etaFinalAt: null,
  };
}
```

- [ ] **Step 2: Tạo `src/lib/progress/test-helpers.ts`** (chỉ dùng trong test)

Tuyến thẳng theo vĩ tuyến 10°, từ kinh độ 106.00 tới 106.10, gồm 10 đoạn. Mỗi đoạn 0.01° ≈ 1 095 m, tốc độ 20 m/s. Có 3 điểm dừng ở chỉ số 0, 5, 10; điểm giữa nghỉ 15 phút.

```ts
import { haversineM } from '@/lib/geo';
import type { RouteResult } from '@/lib/routing/types';
import type { LngLat } from '@/lib/types';
import type { PositionInput, StopState } from './types';

export const START = '2026-12-01T00:00:00.000Z';
export const at = (sec: number) => new Date(Date.parse(START) + sec * 1000).toISOString();

export function makeLineRoute(): RouteResult {
  const geometry: LngLat[] = Array.from({ length: 11 }, (_, i) => [106 + i * 0.01, 10]);
  const segDistanceM = geometry
    .slice(1)
    .map((c, i) => haversineM({ lat: geometry[i][1], lng: geometry[i][0] }, { lat: c[1], lng: c[0] }));
  const segDurationS = segDistanceM.map((d) => d / 20);
  return {
    geometry,
    segDistanceM,
    segDurationS,
    segMaxspeedKmh: segDistanceM.map(() => null),
    legEndIndex: [5, 10],
    totalDistanceM: segDistanceM.reduce((a, b) => a + b, 0),
    totalDurationS: segDurationS.reduce((a, b) => a + b, 0),
  };
}

/** Độ dài một đoạn của tuyến test (m) */
export const SEG = makeLineRoute().segDistanceM[0];

export function makeStops(): StopState[] {
  return [
    { seq: 0, lat: 10, lng: 106.0, plannedDwellMin: 0, routeIndex: 0, arrivedAt: START, departedAt: null },
    { seq: 1, lat: 10, lng: 106.05, plannedDwellMin: 15, routeIndex: 5, arrivedAt: null, departedAt: null },
    { seq: 2, lat: 10, lng: 106.1, plannedDwellMin: 0, routeIndex: 10, arrivedAt: null, departedAt: null },
  ];
}

export function pt(lng: number, sec: number, extra: Partial<PositionInput> = {}): PositionInput {
  return { lat: 10, lng, speedMps: 20, heading: 90, accuracyM: 10, recordedAt: at(sec), ...extra };
}
```

- [ ] **Step 3: Viết test thất bại `src/lib/progress/route-context.test.ts`**

```ts
import { describe, expect, it } from 'vitest';
import { durationAt, makeRouteContext, positionAlong } from './route-context';
import { makeLineRoute, SEG } from './test-helpers';

const ctx = makeRouteContext(makeLineRoute());

describe('makeRouteContext', () => {
  it('cộng dồn quãng đường và thời gian theo chỉ số toạ độ', () => {
    expect(ctx.cumDist).toHaveLength(11);
    expect(ctx.cumDist[0]).toBe(0);
    expect(ctx.cumDist[5]).toBeCloseTo(5 * SEG, 6);
    expect(ctx.cumDur[10]).toBeCloseTo((10 * SEG) / 20, 6);
  });
});

describe('positionAlong', () => {
  it('giữa đoạn 2', () => {
    const r = positionAlong(ctx, 2.5 * SEG);
    expect(r.seg).toBe(2);
    expect(r.frac).toBeCloseTo(0.5, 6);
  });
  it('đầu tuyến', () => {
    expect(positionAlong(ctx, 0)).toEqual({ seg: 0, frac: 0 });
  });
  it('vượt cuối tuyến thì kẹp ở đoạn cuối, frac = 1', () => {
    expect(positionAlong(ctx, 99 * SEG)).toEqual({ seg: 9, frac: 1 });
  });
});

describe('durationAt', () => {
  it('thời gian chạy tới một vị trí trên tuyến', () => {
    expect(durationAt(ctx, 2.5 * SEG)).toBeCloseTo((2.5 * SEG) / 20, 6);
    expect(durationAt(ctx, ctx.cumDist[10])).toBeCloseTo(ctx.cumDur[10], 6);
  });
});
```

- [ ] **Step 4: Chạy test, xác nhận thất bại**

Run: `npx vitest run src/lib/progress/route-context.test.ts`
Expected: FAIL — không resolve được `./route-context`.

- [ ] **Step 5: Viết `src/lib/progress/route-context.ts`**

```ts
import type { RouteResult } from '@/lib/routing/types';

export interface RouteContext {
  route: RouteResult;
  /** cumDist[i] = quãng đường từ đầu tuyến tới toạ độ i */
  cumDist: number[];
  /** cumDur[i] = thời gian chạy từ đầu tuyến tới toạ độ i */
  cumDur: number[];
}

export function makeRouteContext(route: RouteResult): RouteContext {
  const n = route.segDistanceM.length;
  const cumDist = new Array<number>(n + 1);
  const cumDur = new Array<number>(n + 1);
  cumDist[0] = 0;
  cumDur[0] = 0;
  for (let i = 0; i < n; i++) {
    cumDist[i + 1] = cumDist[i] + route.segDistanceM[i];
    cumDur[i + 1] = cumDur[i] + route.segDurationS[i];
  }
  return { route, cumDist, cumDur };
}

/** Đoạn chứa vị trí cách đầu tuyến distanceM, và tỉ lệ đã đi trên đoạn đó. */
export function positionAlong(ctx: RouteContext, distanceM: number): { seg: number; frac: number } {
  const n = ctx.route.segDistanceM.length;
  if (n === 0) return { seg: 0, frac: 0 };
  let lo = 0;
  let hi = n - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (ctx.cumDist[mid] <= distanceM) lo = mid;
    else hi = mid - 1;
  }
  const len = ctx.route.segDistanceM[lo];
  const frac = len > 0 ? Math.min(1, Math.max(0, (distanceM - ctx.cumDist[lo]) / len)) : 0;
  return { seg: lo, frac };
}

/** Thời gian chạy (theo Mapbox) từ đầu tuyến tới vị trí cách đầu tuyến distanceM. */
export function durationAt(ctx: RouteContext, distanceM: number): number {
  const { seg, frac } = positionAlong(ctx, distanceM);
  return ctx.cumDur[seg] + frac * (ctx.route.segDurationS[seg] ?? 0);
}
```

- [ ] **Step 6: Chạy test, xác nhận đạt**

Run: `npx vitest run src/lib/progress/route-context.test.ts`
Expected: PASS (5 tests).

- [ ] **Step 7: Commit**

```bash
git add src/lib/progress
git commit -m "feat(progress): add progress types and route context"
```

---

### Task 8: ETA cho từng điểm dừng

**Files:**
- Create: `src/lib/progress/eta.ts`
- Test: `src/lib/progress/eta.test.ts`

Quy tắc theo spec mục 9.6: lấy thời gian chạy còn lại theo `segDurationS`, cộng `planned_dwell_min` của các điểm trung gian chưa tới, và cộng phần dwell còn lại nếu đang nghỉ ở một điểm. Điểm cuối không cộng dwell.

- [ ] **Step 1: Viết test thất bại `src/lib/progress/eta.test.ts`**

```ts
import { describe, expect, it } from 'vitest';
import { computeStopEtas } from './eta';
import { makeRouteContext } from './route-context';
import { at, makeLineRoute, makeStops, SEG } from './test-helpers';
import { initialProgress } from './types';

const ctx = makeRouteContext(makeLineRoute());
const secAfter = (iso: string, base: string) => (Date.parse(iso) - Date.parse(base)) / 1000;

describe('computeStopEtas', () => {
  it('đang chạy giữa điểm 0 và 1: cộng dwell của điểm 1 vào ETA điểm 2', () => {
    const state = { ...initialProgress(), currentStopSeq: null, nextStopSeq: 1, distanceDoneM: 2 * SEG };
    const etas = computeStopEtas(ctx, makeStops(), state, at(100));
    expect(secAfter(etas[1], at(100))).toBeCloseTo((3 * SEG) / 20, 0);
    expect(secAfter(etas[2], at(100))).toBeCloseTo((8 * SEG) / 20 + 15 * 60, 0);
    expect(etas[0]).toBeUndefined();
  });

  it('đang nghỉ ở điểm 1 được 5 phút: cộng 10 phút dwell còn lại', () => {
    const stops = makeStops();
    stops[1].arrivedAt = at(200);
    const state = { ...initialProgress(), currentStopSeq: 1, nextStopSeq: 2, distanceDoneM: 5 * SEG };
    const etas = computeStopEtas(ctx, stops, state, at(500));
    expect(secAfter(etas[2], at(500))).toBeCloseTo((5 * SEG) / 20 + 600, 0);
  });

  it('nghỉ quá giờ thì phần dwell còn lại là 0', () => {
    const stops = makeStops();
    stops[1].arrivedAt = at(0);
    const state = { ...initialProgress(), currentStopSeq: 1, nextStopSeq: 2, distanceDoneM: 5 * SEG };
    const etas = computeStopEtas(ctx, stops, state, at(3600));
    expect(secAfter(etas[2], at(3600))).toBeCloseTo((5 * SEG) / 20, 0);
  });

  it('không còn điểm kế tiếp → rỗng', () => {
    const state = { ...initialProgress(), currentStopSeq: 2, nextStopSeq: null, distanceDoneM: 10 * SEG };
    expect(computeStopEtas(ctx, makeStops(), state, at(9999))).toEqual({});
  });
});
```

- [ ] **Step 2: Chạy test, xác nhận thất bại**

Run: `npx vitest run src/lib/progress/eta.test.ts`
Expected: FAIL — không resolve được `./eta`.

- [ ] **Step 3: Viết `src/lib/progress/eta.ts`**

```ts
import { durationAt, type RouteContext } from './route-context';
import type { ProgressState, StopState } from './types';

/** ETA (ISO) cho mọi điểm dừng từ nextStopSeq trở đi, tính tại thời điểm nowIso. */
export function computeStopEtas(
  ctx: RouteContext,
  stops: StopState[],
  state: ProgressState,
  nowIso: string,
): Record<number, string> {
  const out: Record<number, string> = {};
  if (state.nextStopSeq === null) return out;
  const now = Date.parse(nowIso);
  const tNow = durationAt(ctx, state.distanceDoneM);

  let extraS = 0;
  if (state.currentStopSeq !== null) {
    const cur = stops[state.currentStopSeq];
    const stayedS = cur.arrivedAt ? (now - Date.parse(cur.arrivedAt)) / 1000 : 0;
    extraS += Math.max(0, cur.plannedDwellMin * 60 - stayedS);
  }

  for (let s = state.nextStopSeq; s < stops.length; s++) {
    const travelS = Math.max(0, ctx.cumDur[stops[s].routeIndex] - tNow);
    out[s] = new Date(now + (travelS + extraS) * 1000).toISOString();
    if (s < stops.length - 1) extraS += stops[s].plannedDwellMin * 60;
  }
  return out;
}
```

- [ ] **Step 4: Chạy test, xác nhận đạt**

Run: `npx vitest run src/lib/progress/eta.test.ts`
Expected: PASS (4 tests).

- [ ] **Step 5: Commit**

```bash
git add src/lib/progress/eta.ts src/lib/progress/eta.test.ts
git commit -m "feat(progress): compute per-stop ETAs including dwell time"
```

---

### Task 9: Xử lý một lô vị trí (`processBatch`)

**Files:**
- Create: `src/lib/progress/process-batch.ts`
- Test: `src/lib/progress/process-batch.test.ts`

Task này làm mục 9 của spec, cộng điểm 1–3 trong phần "Những điểm plan làm rõ". Đây là hàm thuần: không I/O, không đọc đồng hồ hệ thống.

- [ ] **Step 1: Viết test thất bại `src/lib/progress/process-batch.test.ts`**

```ts
import { describe, expect, it } from 'vitest';
import { processBatch } from './process-batch';
import { makeRouteContext } from './route-context';
import { at, makeLineRoute, makeStops, pt, SEG } from './test-helpers';
import { initialProgress, type ProgressState, type StopState } from './types';

const ctx = makeRouteContext(makeLineRoute());
type Prev = { state: ProgressState; stops: StopState[] };
const run = (points: ReturnType<typeof pt>[], prev: Prev = { state: initialProgress(), stops: makeStops() }) =>
  processBatch(ctx, prev.stops, prev.state, points);
const secAfter = (iso: string | null, base: string) => (Date.parse(iso!) - Date.parse(base)) / 1000;

describe('processBatch – chiếu lên tuyến', () => {
  it('tính quãng đã đi từ điểm chiếu', () => {
    const r = run([pt(106.025, 60)]);
    expect(r.state.distanceDoneM).toBeCloseTo(2.5 * SEG, -1);
    expect(r.accepted).toHaveLength(1);
    expect(r.state.lastFixAt).toBe(at(60));
  });

  it('không lùi khi điểm sau nằm phía sau', () => {
    const r = run([pt(106.03, 60), pt(106.01, 120)]);
    expect(r.state.distanceDoneM).toBeCloseTo(3 * SEG, -1);
  });

  it('sắp xếp theo recordedAt trước khi xử lý', () => {
    const r = run([pt(106.03, 120), pt(106.01, 60)]);
    expect(r.state.distanceDoneM).toBeCloseTo(3 * SEG, -1);
    expect(r.accepted.map((a) => a.recordedAt)).toEqual([at(60), at(120)]);
  });
});

describe('processBatch – lọc', () => {
  it('bỏ điểm có accuracy > 100 m', () => {
    const r = run([pt(106.02, 60, { accuracyM: 150 })]);
    expect(r.accepted).toHaveLength(0);
    expect(r.state.distanceDoneM).toBe(0);
  });

  it('bỏ điểm cũ hơn hoặc bằng lastFixAt', () => {
    const first = run([pt(106.02, 60)]);
    const r = run([pt(106.03, 30), pt(106.03, 60)], first);
    expect(r.accepted).toHaveLength(0);
  });
});

describe('processBatch – tốc độ', () => {
  it('dùng coords.speed nếu có', () => {
    const r = run([pt(106.0, 10, { speedMps: 10 })]);
    expect(r.state.speedKmh).toBeCloseTo(36, 6);
  });

  it('tính từ quãng đường/thời gian khi thiếu speed', () => {
    const r = run([pt(106.0, 10, { speedMps: null }), pt(106.01, 70, { speedMps: null })]);
    expect(r.accepted[0].speedKmh).toBeNull();
    expect(r.state.speedKmh).toBeCloseTo((SEG / 60) * 3.6, 0);
  });
});

describe('processBatch – lệch tuyến', () => {
  it('cần ≥ 3 điểm liên tiếp > 300 m, quay về < 150 m thì hết', () => {
    const off = (lng: number, sec: number) => pt(lng, sec, { lat: 10.005 });
    const b1 = run([off(106.02, 60), off(106.021, 65)]);
    expect(b1.state.offRoute).toBe(false);
    expect(b1.state.offRouteStreak).toBe(2);

    const b2 = run([off(106.022, 70)], b1);
    expect(b2.state.offRoute).toBe(true);

    const b3 = run([pt(106.023, 80)], b2);
    expect(b3.state.offRoute).toBe(false);
    expect(b3.state.offRouteStreak).toBe(0);
  });
});

describe('processBatch – điểm dừng', () => {
  it('rời điểm xuất phát khi cách > 400 m', () => {
    const r = run([pt(106.005, 30)]);
    expect(r.stops[0].departedAt).toBe(at(30));
    expect(r.state.currentStopSeq).toBeNull();
    expect(r.state.nextStopSeq).toBe(1);
    expect(r.changedStopSeqs).toEqual([0]);
  });

  it('đến điểm 1 trong 300 m, rời khi > 400 m', () => {
    const b1 = run([pt(106.02, 100), pt(106.049, 200)]);
    expect(b1.stops[1].arrivedAt).toBe(at(200));
    expect(b1.state.currentStopSeq).toBe(1);
    expect(b1.state.nextStopSeq).toBe(2);
    expect(b1.changedStopSeqs).toEqual([0, 1]);

    const b2 = run([pt(106.06, 900)], b1);
    expect(b2.stops[1].departedAt).toBe(at(900));
    expect(b2.state.currentStopSeq).toBeNull();
    expect(b2.state.nextStopSeq).toBe(2);
  });

  it('bỏ qua điểm 1 nếu đã vượt quá nó > 1000 m trên tuyến mà không ghé', () => {
    const r = run([pt(106.02, 100), pt(106.07, 400)]);
    expect(r.stops[1].arrivedAt).toBeNull();
    expect(r.state.nextStopSeq).toBe(2);
  });

  it('đến điểm cuối: next = null, ETA đích = giờ đến', () => {
    const r = run([pt(106.02, 100), pt(106.05, 200), pt(106.06, 1200), pt(106.099, 1500)]);
    expect(r.stops[2].arrivedAt).toBe(at(1500));
    expect(r.state.currentStopSeq).toBe(2);
    expect(r.state.nextStopSeq).toBeNull();
    expect(r.state.etaNextAt).toBeNull();
    expect(r.state.etaFinalAt).toBe(at(1500));
  });
});

describe('processBatch – ETA', () => {
  it('đang chạy: ETA điểm kế và đích (có dwell 15 phút của điểm 1)', () => {
    const r = run([pt(106.02, 100)]);
    expect(secAfter(r.state.etaNextAt, at(100))).toBeCloseTo((3 * SEG) / 20, 0);
    expect(secAfter(r.state.etaFinalAt, at(100))).toBeCloseTo((8 * SEG) / 20 + 900, 0);
  });

  it('đang nghỉ ở điểm 1 được 5 phút: cộng 10 phút còn lại', () => {
    const b1 = run([pt(106.02, 100), pt(106.049, 200)]);
    const b2 = run([pt(106.05, 500)], b1);
    expect(b2.state.currentStopSeq).toBe(1);
    expect(secAfter(b2.state.etaFinalAt, at(500))).toBeCloseTo((5 * SEG) / 20 + 600, 0);
    expect(b2.state.etaNextAt).toBe(b2.state.etaFinalAt);
  });

  it('không thay đổi input', () => {
    const stops = makeStops();
    const state = initialProgress();
    processBatch(ctx, stops, state, [pt(106.02, 100)]);
    expect(stops[0].departedAt).toBeNull();
    expect(state.distanceDoneM).toBe(0);
  });
});
```

- [ ] **Step 2: Chạy test, xác nhận thất bại**

Run: `npx vitest run src/lib/progress/process-batch.test.ts`
Expected: FAIL — không resolve được `./process-batch`.

- [ ] **Step 3: Viết `src/lib/progress/process-batch.ts`**

```ts
import { haversineM, nearestSegment } from '@/lib/geo';
import { computeStopEtas } from './eta';
import { positionAlong, type RouteContext } from './route-context';
import {
  THRESHOLDS as T,
  type AcceptedPosition,
  type BatchResult,
  type PositionInput,
  type ProgressState,
  type StopState,
} from './types';

export function processBatch(
  ctx: RouteContext,
  stopsIn: StopState[],
  stateIn: ProgressState,
  points: PositionInput[],
): BatchResult {
  const stops = stopsIn.map((s) => ({ ...s }));
  let state: ProgressState = { ...stateIn };
  const accepted: AcceptedPosition[] = [];
  const changed = new Set<number>();
  const nextAfter = (seq: number) => (seq + 1 < stops.length ? seq + 1 : null);

  const sorted = [...points].sort((a, b) => Date.parse(a.recordedAt) - Date.parse(b.recordedAt));

  for (const p of sorted) {
    const t = Date.parse(p.recordedAt);
    if (state.lastFixAt && t <= Date.parse(state.lastFixAt)) continue;
    // 1. Lọc
    if (p.accuracyM !== null && p.accuracyM > T.maxAccuracyM) continue;

    // 2. Tốc độ
    let speedKmh = p.speedMps !== null ? p.speedMps * 3.6 : null;
    if (speedKmh === null && state.lat !== null && state.lng !== null && state.lastFixAt) {
      const dt = (t - Date.parse(state.lastFixAt)) / 1000;
      if (dt > 0) speedKmh = (haversineM({ lat: state.lat, lng: state.lng }, p) / dt) * 3.6;
    }

    // 3. Chiếu lên tuyến trong cửa sổ quanh vị trí đã đạt
    const { seg } = positionAlong(ctx, state.distanceDoneM);
    const hit = nearestSegment(p, ctx.route.geometry, seg - T.windowBack, seg + T.windowAhead);
    const along = ctx.cumDist[hit.segIndex] + hit.t * ctx.route.segDistanceM[hit.segIndex];
    const distanceDoneM = Math.max(state.distanceDoneM, along);

    // 4. Lệch tuyến
    let { offRoute, offRouteStreak } = state;
    if (hit.distanceM > T.offRouteM) {
      offRouteStreak += 1;
      if (offRouteStreak >= T.offRouteStreak) offRoute = true;
    } else {
      offRouteStreak = 0;
      if (hit.distanceM < T.backOnRouteM) offRoute = false;
    }

    // 5. Đến / rời / bỏ qua điểm dừng
    let { currentStopSeq, nextStopSeq } = state;
    if (currentStopSeq !== null) {
      const cur = stops[currentStopSeq];
      if (haversineM(p, cur) > T.departM) {
        cur.departedAt = p.recordedAt;
        changed.add(cur.seq);
        currentStopSeq = null;
      }
    } else {
      while (nextStopSeq !== null) {
        const nxt = stops[nextStopSeq];
        if (haversineM(p, nxt) <= T.arriveM) {
          nxt.arrivedAt = p.recordedAt;
          changed.add(nxt.seq);
          currentStopSeq = nxt.seq;
          nextStopSeq = nextAfter(nxt.seq);
          break;
        }
        if (distanceDoneM > ctx.cumDist[nxt.routeIndex] + T.skipPastM) {
          nextStopSeq = nextAfter(nxt.seq);
          continue;
        }
        break;
      }
    }

    state = {
      lat: p.lat,
      lng: p.lng,
      speedKmh,
      heading: p.heading,
      lastFixAt: p.recordedAt,
      distanceDoneM,
      currentStopSeq,
      nextStopSeq,
      offRoute,
      offRouteStreak,
      etaNextAt: null,
      etaFinalAt: null,
    };
    accepted.push({
      lat: p.lat,
      lng: p.lng,
      speedKmh,
      heading: p.heading,
      accuracyM: p.accuracyM,
      recordedAt: p.recordedAt,
    });
  }

  // 6. ETA tại thời điểm GPS cuối cùng
  if (accepted.length > 0 && state.lastFixAt) {
    const etas = computeStopEtas(ctx, stops, state, state.lastFixAt);
    const last = stops.length - 1;
    state.etaNextAt = state.nextStopSeq !== null ? (etas[state.nextStopSeq] ?? null) : null;
    state.etaFinalAt = etas[last] ?? stops[last].arrivedAt;
  }

  return { state, stops, accepted, changedStopSeqs: [...changed].sort((a, b) => a - b) };
}
```

- [ ] **Step 4: Chạy test, xác nhận đạt**

Run: `npx vitest run src/lib/progress`
Expected: PASS toàn bộ (riêng process-batch: 15 tests).

- [ ] **Step 5: Commit**

```bash
git add src/lib/progress
git commit -m "feat(progress): process GPS batches (projection, off-route, stops, ETA)"
```

---

### Task 10: Share token, danh sách chủ chuyến, schema Zod

**Files:**
- Create: `src/lib/share-token.ts`, `src/lib/auth/owner.ts`, `src/lib/validation.ts`
- Test: `src/lib/share-token.test.ts`, `src/lib/auth/owner.test.ts`, `src/lib/validation.test.ts`

- [ ] **Step 1: Viết test thất bại**

`src/lib/share-token.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { isShareToken, newShareToken } from './share-token';

describe('newShareToken', () => {
  it('22 ký tự base64url (128 bit)', () => {
    const t = newShareToken();
    expect(t).toMatch(/^[A-Za-z0-9_-]{22}$/);
    expect(isShareToken(t)).toBe(true);
  });
  it('không trùng', () => {
    const set = new Set(Array.from({ length: 1000 }, newShareToken));
    expect(set.size).toBe(1000);
  });
  it('isShareToken từ chối chuỗi sai dạng', () => {
    expect(isShareToken('abc')).toBe(false);
    expect(isShareToken('../../etc/passwd/aaaaaa')).toBe(false);
  });
});
```

`src/lib/auth/owner.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { isOwnerEmail, parseOwnerEmails } from './owner';

describe('OWNER_EMAILS', () => {
  it('tách dấu phẩy, bỏ khoảng trắng, không phân biệt hoa thường', () => {
    expect([...parseOwnerEmails(' A@x.com, b@Y.com ,,')]).toEqual(['a@x.com', 'b@y.com']);
  });
  it('isOwnerEmail', () => {
    expect(isOwnerEmail('B@y.com', 'a@x.com,b@y.com')).toBe(true);
    expect(isOwnerEmail('c@z.com', 'a@x.com,b@y.com')).toBe(false);
    expect(isOwnerEmail(null, 'a@x.com')).toBe(false);
    expect(isOwnerEmail('a@x.com', '')).toBe(false);
  });
});
```

`src/lib/validation.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { createTripBody, positionsBody } from './validation';

const stop = (name: string) => ({ name, lat: 10, lng: 106, plannedDwellMin: 0 });

describe('createTripBody', () => {
  it('hợp lệ', () => {
    const r = createTripBody.safeParse({ title: 'Đi Pleiku', stops: [stop('A'), stop('B')] });
    expect(r.success).toBe(true);
  });
  it('cần ít nhất 2 điểm và tối đa 25', () => {
    expect(createTripBody.safeParse({ title: 'x', stops: [stop('A')] }).success).toBe(false);
    const many = Array.from({ length: 26 }, (_, i) => stop(`P${i}`));
    expect(createTripBody.safeParse({ title: 'x', stops: many }).success).toBe(false);
  });
  it('từ chối toạ độ ngoài phạm vi', () => {
    const bad = { title: 'x', stops: [stop('A'), { ...stop('B'), lat: 91 }] };
    expect(createTripBody.safeParse(bad).success).toBe(false);
  });
});

describe('positionsBody', () => {
  const p = { lat: 10, lng: 106, speedMps: null, heading: null, accuracyM: 5, recordedAt: '2026-12-01T00:00:00.000Z' };
  it('hợp lệ', () => {
    expect(positionsBody.safeParse({ positions: [p] }).success).toBe(true);
  });
  it('tối đa 50 điểm mỗi lô', () => {
    expect(positionsBody.safeParse({ positions: Array(51).fill(p) }).success).toBe(false);
  });
  it('recordedAt phải là ISO datetime', () => {
    expect(positionsBody.safeParse({ positions: [{ ...p, recordedAt: 'hôm qua' }] }).success).toBe(false);
  });
});
```

- [ ] **Step 2: Chạy test, xác nhận thất bại**

Run: `npx vitest run src/lib/share-token.test.ts src/lib/auth src/lib/validation.test.ts`
Expected: FAIL — không resolve được các module.

- [ ] **Step 3: Viết `src/lib/share-token.ts`**

```ts
const TOKEN_RE = /^[A-Za-z0-9_-]{22}$/;

export function newShareToken(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Buffer.from(bytes).toString('base64url');
}

export function isShareToken(value: string): boolean {
  return TOKEN_RE.test(value);
}
```

- [ ] **Step 4: Viết `src/lib/auth/owner.ts`**

```ts
export function parseOwnerEmails(raw: string = process.env.OWNER_EMAILS ?? ''): Set<string> {
  return new Set(
    raw
      .split(',')
      .map((e) => e.trim().toLowerCase())
      .filter(Boolean),
  );
}

export function isOwnerEmail(email: string | null | undefined, raw?: string): boolean {
  if (!email) return false;
  return parseOwnerEmails(raw).has(email.trim().toLowerCase());
}
```

- [ ] **Step 5: Viết `src/lib/validation.ts`**

```ts
import { z } from 'zod';

const lat = z.number().min(-90).max(90);
const lng = z.number().min(-180).max(180);

export const parseLinkBody = z.object({ url: z.string().trim().min(1).max(4000) });

export const stopInput = z.object({
  name: z.string().trim().min(1).max(200),
  lat,
  lng,
  plannedDwellMin: z.number().int().min(0).max(24 * 60),
});

export const createTripBody = z.object({
  title: z.string().trim().min(1).max(200),
  sourceUrl: z.string().trim().max(4000).nullable().optional(),
  plannedStartAt: z.string().datetime({ offset: true }).nullable().optional(),
  stops: z.array(stopInput).min(2).max(25),
});
export type CreateTripInput = z.infer<typeof createTripBody>;

export const positionInput = z.object({
  lat,
  lng,
  speedMps: z.number().min(0).max(100).nullable(),
  heading: z.number().min(0).max(360).nullable(),
  accuracyM: z.number().min(0).nullable(),
  recordedAt: z.string().datetime({ offset: true }),
});

export const positionsBody = z.object({ positions: z.array(positionInput).min(1).max(50) });
```

- [ ] **Step 6: Chạy test, xác nhận đạt**

Run: `npm test`
Expected: PASS toàn bộ các test từ Task 2 tới Task 10.

- [ ] **Step 7: Commit**

```bash
git add src/lib/share-token.ts src/lib/share-token.test.ts src/lib/auth src/lib/validation.ts src/lib/validation.test.ts
git commit -m "feat: add share token, owner email allowlist, and Zod input schemas"
```

---

### Task 11: Supabase local và migration CSDL

**Files:**
- Create: `supabase/config.toml` (CLI sinh), `supabase/migrations/20261125000000_init.sql`, `supabase/templates/magic_link.html`
- Create: `.env.local` (không commit)

Cần Docker Desktop đang chạy.

- [ ] **Step 1: Khởi tạo Supabase local**

```bash
npx supabase init
```

Expected: tạo `supabase/config.toml`.

- [ ] **Step 2: Sửa `supabase/config.toml`**

Trong mục `[auth]`, đặt các khoá sau (sửa dòng đã có, không thêm trùng):

```toml
[auth]
site_url = "http://localhost:3000"
additional_redirect_urls = ["http://localhost:3000/auth/confirm"]
enable_signup = false
```

Trong mục `[auth.email]`:

```toml
[auth.email]
enable_signup = false
```

Thêm mục mới:

```toml
[auth.email.template.magic_link]
subject = "Đăng nhập Route Tracker"
content_path = "./supabase/templates/magic_link.html"
```

- [ ] **Step 3: Tạo `supabase/templates/magic_link.html`**

```html
<h2>Đăng nhập Route Tracker</h2>
<p>
  <a href="{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=email">Bấm vào đây để đăng nhập</a>
</p>
<p>Nếu bạn không yêu cầu đăng nhập, hãy bỏ qua email này.</p>
```

- [ ] **Step 4: Tạo `supabase/migrations/20261125000000_init.sql`**

```sql
create table public.trips (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users on delete cascade,
  title text not null,
  source_url text,
  status text not null default 'planned' check (status in ('planned', 'active', 'finished')),
  share_token text not null unique,
  planned_start_at timestamptz,
  started_at timestamptz,
  finished_at timestamptz,
  route jsonb not null,
  total_distance_m int not null,
  total_duration_s int not null,
  created_at timestamptz not null default now()
);
create index trips_owner_created on public.trips (owner_id, created_at desc);

create table public.stops (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips on delete cascade,
  seq int not null,
  name text not null,
  lat double precision not null,
  lng double precision not null,
  planned_dwell_min int not null default 0,
  route_index int not null,
  arrived_at timestamptz,
  departed_at timestamptz,
  unique (trip_id, seq)
);

create table public.positions (
  id bigint generated always as identity primary key,
  trip_id uuid not null references public.trips on delete cascade,
  lat double precision not null,
  lng double precision not null,
  speed_kmh real,
  heading real,
  accuracy_m real,
  recorded_at timestamptz not null,
  received_at timestamptz not null default now()
);
create index positions_trip_recorded on public.positions (trip_id, recorded_at);

create table public.trip_progress (
  trip_id uuid primary key references public.trips on delete cascade,
  lat double precision,
  lng double precision,
  speed_kmh real,
  heading real,
  last_fix_at timestamptz,
  distance_done_m int not null default 0,
  current_stop_seq int,
  next_stop_seq int,
  off_route boolean not null default false,
  off_route_streak int not null default 0,
  eta_next_at timestamptz,
  eta_final_at timestamptz,
  updated_at timestamptz not null default now()
);

alter table public.trips enable row level security;
alter table public.stops enable row level security;
alter table public.positions enable row level security;
alter table public.trip_progress enable row level security;

create policy "owner_all" on public.trips for all to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));

create policy "owner_all" on public.stops for all to authenticated
  using (exists (select 1 from public.trips t where t.id = trip_id and t.owner_id = (select auth.uid())))
  with check (exists (select 1 from public.trips t where t.id = trip_id and t.owner_id = (select auth.uid())));

create policy "owner_all" on public.positions for all to authenticated
  using (exists (select 1 from public.trips t where t.id = trip_id and t.owner_id = (select auth.uid())))
  with check (exists (select 1 from public.trips t where t.id = trip_id and t.owner_id = (select auth.uid())));

create policy "owner_all" on public.trip_progress for all to authenticated
  using (exists (select 1 from public.trips t where t.id = trip_id and t.owner_id = (select auth.uid())))
  with check (exists (select 1 from public.trips t where t.id = trip_id and t.owner_id = (select auth.uid())));
```

- [ ] **Step 5: Chạy Supabase và áp migration**

```bash
npx supabase start
npx supabase db reset
```

Expected: `Applying migration 20261125000000_init.sql...` và `Finished supabase db reset`.

- [ ] **Step 6: Tạo `.env.local` từ thông tin local**

Run: `npx supabase status`
Copy `API URL` vào `NEXT_PUBLIC_SUPABASE_URL`, `anon key` vào `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `service_role key` vào `SUPABASE_SERVICE_ROLE_KEY` trong `.env.local` (theo mẫu `.env.example`). Đặt `OWNER_EMAILS` và `E2E_OWNER_EMAIL` cùng một email của bạn. Chưa có Mapbox token thì tạm đặt `ROUTING_PROVIDER=fake`.

- [ ] **Step 7: Kiểm tra RLS đã bật**

Mở Studio tại `http://127.0.0.1:54323` → SQL Editor, chạy:

```sql
select tablename, rowsecurity from pg_tables
where schemaname = 'public' order by tablename;
```

Expected: 4 dòng `positions`, `stops`, `trip_progress`, `trips`, tất cả `rowsecurity = true`.

- [ ] **Step 8: Commit**

```bash
git add supabase
git commit -m "feat(db): add Supabase schema, RLS policies, and magic link template"
```

---

### Task 12: Supabase client, middleware và đăng nhập magic link

**Files:**
- Create: `src/lib/env.ts`, `src/lib/supabase/server.ts`, `src/lib/supabase/browser.ts`, `src/lib/supabase/admin.ts`, `src/lib/supabase/middleware.ts`, `src/middleware.ts`, `src/lib/auth/get-owner.ts`, `src/app/login/page.tsx`, `src/app/login/LoginForm.tsx`, `src/app/login/actions.ts`, `src/app/auth/confirm/route.ts`, `scripts/create-owner.ts`
- Modify: `src/app/globals.css`, `src/app/layout.tsx`

- [ ] **Step 1: Tạo `src/lib/env.ts`**

```ts
/** Biến NEXT_PUBLIC_* phải được tham chiếu nguyên văn để Next.js nhúng vào bundle trình duyệt. */
export const publicEnv = {
  supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL ?? '',
  supabaseAnonKey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? '',
  appUrl: process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000',
};

export function requireServerEnv(name: 'SUPABASE_SERVICE_ROLE_KEY' | 'MAPBOX_ACCESS_TOKEN'): string {
  const value = process.env[name];
  if (!value) throw new Error(`Thiếu biến môi trường ${name}`);
  return value;
}
```

- [ ] **Step 2: Tạo các Supabase client**

`src/lib/supabase/server.ts`:

```ts
import 'server-only';
import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';
import { publicEnv } from '@/lib/env';

export async function createSupabaseServerClient() {
  const cookieStore = await cookies();
  return createServerClient(publicEnv.supabaseUrl, publicEnv.supabaseAnonKey, {
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll: (list) => {
        try {
          list.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
        } catch {
          // Gọi từ Server Component thì không set được cookie; middleware đã làm mới session.
        }
      },
    },
  });
}
```

`src/lib/supabase/browser.ts`:

```ts
import { createBrowserClient } from '@supabase/ssr';
import { publicEnv } from '@/lib/env';

export function createSupabaseBrowserClient() {
  return createBrowserClient(publicEnv.supabaseUrl, publicEnv.supabaseAnonKey);
}
```

`src/lib/supabase/admin.ts`:

```ts
import 'server-only';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { publicEnv, requireServerEnv } from '@/lib/env';

let client: SupabaseClient | null = null;

/** Service role: bỏ qua RLS. Chỉ gọi sau khi đã kiểm tra quyền. */
export function createSupabaseAdmin(): SupabaseClient {
  client ??= createClient(publicEnv.supabaseUrl, requireServerEnv('SUPABASE_SERVICE_ROLE_KEY'), {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return client;
}
```

`src/lib/supabase/middleware.ts`:

```ts
import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import { publicEnv } from '@/lib/env';

/** Làm mới session và chuyển về /login nếu chưa đăng nhập. */
export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request });
  const supabase = createServerClient(publicEnv.supabaseUrl, publicEnv.supabaseAnonKey, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (list) => {
        list.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        list.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    const url = request.nextUrl.clone();
    url.pathname = '/login';
    url.search = '';
    return NextResponse.redirect(url);
  }
  return response;
}
```

`src/middleware.ts`:

```ts
import type { NextRequest } from 'next/server';
import { updateSession } from '@/lib/supabase/middleware';

export function middleware(request: NextRequest) {
  return updateSession(request);
}

export const config = { matcher: ['/', '/trips/:path*'] };
```

- [ ] **Step 3: Tạo `src/lib/auth/get-owner.ts`**

```ts
import 'server-only';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { isOwnerEmail } from './owner';

export interface Owner {
  id: string;
  email: string;
}

export async function getOwner(): Promise<Owner | null> {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user?.email || !isOwnerEmail(user.email)) return null;
  return { id: user.id, email: user.email };
}
```

- [ ] **Step 4: Server action đăng nhập/đăng xuất `src/app/login/actions.ts`**

Chỉ email trong `OWNER_EMAILS` mới thực sự được gửi link, nhưng thông báo trả về luôn giống nhau để không lộ email nào hợp lệ.

```ts
'use server';

import { redirect } from 'next/navigation';
import { isOwnerEmail } from '@/lib/auth/owner';
import { publicEnv } from '@/lib/env';
import { createSupabaseServerClient } from '@/lib/supabase/server';

export interface LoginState {
  status: 'idle' | 'sent' | 'error';
  message: string;
}

export async function sendMagicLink(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const email = String(formData.get('email') ?? '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+$/.test(email)) return { status: 'error', message: 'Email không hợp lệ.' };

  if (isOwnerEmail(email)) {
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.auth.signInWithOtp({
      email,
      options: { shouldCreateUser: false, emailRedirectTo: `${publicEnv.appUrl}/auth/confirm` },
    });
    if (error) {
      console.error('signInWithOtp', error.message);
      return { status: 'error', message: 'Không gửi được email, hãy thử lại sau 1 phút.' };
    }
  }
  return { status: 'sent', message: 'Nếu email được phép, link đăng nhập đã được gửi. Hãy kiểm tra hộp thư.' };
}

export async function signOut() {
  const supabase = await createSupabaseServerClient();
  await supabase.auth.signOut();
  redirect('/login');
}
```

- [ ] **Step 5: Trang đăng nhập**

`src/app/login/LoginForm.tsx`:

```tsx
'use client';

import { useActionState } from 'react';
import { sendMagicLink, type LoginState } from './actions';

const initial: LoginState = { status: 'idle', message: '' };

export function LoginForm() {
  const [state, action, pending] = useActionState(sendMagicLink, initial);
  return (
    <form action={action} className="space-y-3">
      <label className="block">
        <span className="label">Email</span>
        <input name="email" type="email" required autoComplete="email" className="input w-full" />
      </label>
      <button type="submit" disabled={pending} className="btn-primary w-full">
        {pending ? 'Đang gửi…' : 'Gửi link đăng nhập'}
      </button>
      {state.message && (
        <p className={state.status === 'error' ? 'text-red-700' : 'text-green-700'}>{state.message}</p>
      )}
    </form>
  );
}
```

`src/app/login/page.tsx`:

```tsx
import { LoginForm } from './LoginForm';

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  return (
    <main className="mx-auto max-w-sm space-y-4 p-6">
      <h1 className="text-xl font-semibold">Đăng nhập</h1>
      {error && <p className="text-red-700">Link đăng nhập không hợp lệ hoặc đã hết hạn.</p>}
      <LoginForm />
    </main>
  );
}
```

- [ ] **Step 6: Route xác nhận `src/app/auth/confirm/route.ts`**

```ts
import type { EmailOtpType } from '@supabase/supabase-js';
import { NextResponse, type NextRequest } from 'next/server';
import { isOwnerEmail } from '@/lib/auth/owner';
import { createSupabaseServerClient } from '@/lib/supabase/server';

export async function GET(request: NextRequest) {
  const tokenHash = request.nextUrl.searchParams.get('token_hash');
  const type = request.nextUrl.searchParams.get('type') as EmailOtpType | null;

  if (tokenHash && type) {
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash });
    if (!error && isOwnerEmail(data.user?.email)) {
      return NextResponse.redirect(new URL('/', request.url));
    }
    if (!error) await supabase.auth.signOut();
  }
  return NextResponse.redirect(new URL('/login?error=link', request.url));
}
```

- [ ] **Step 7: Script tạo user chủ chuyến `scripts/create-owner.ts`**

```ts
import { loadEnvConfig } from '@next/env';
import { createClient } from '@supabase/supabase-js';

async function main() {
  loadEnvConfig(process.cwd());
  const email = process.argv[2];
  if (!email) throw new Error('Cách dùng: npx tsx scripts/create-owner.ts <email>');
  const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false },
  });
  const { data, error } = await admin.auth.admin.createUser({ email, email_confirm: true });
  if (error) throw error;
  console.log('Đã tạo user', data.user.id, data.user.email);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
```

Run: `npx tsx scripts/create-owner.ts <email trong OWNER_EMAILS>`
Expected: `Đã tạo user <uuid> <email>`

- [ ] **Step 8: CSS dùng chung và layout**

Thêm vào cuối `src/app/globals.css`:

```css
.input {
  border: 1px solid #cbd5e1;
  border-radius: 6px;
  padding: 6px 10px;
  background: #fff;
  color: #0f172a;
}
.label {
  display: block;
  font-size: 0.875rem;
  color: #64748b;
  margin-bottom: 4px;
}
.btn-primary,
.btn-secondary,
.btn-danger {
  border-radius: 8px;
  padding: 10px 16px;
  font-weight: 600;
}
.btn-primary { background: #2563eb; color: #fff; }
.btn-secondary { background: #e2e8f0; color: #0f172a; }
.btn-danger { background: #dc2626; color: #fff; }
button:disabled { opacity: 0.6; }
```

Trong `src/app/layout.tsx`, đổi `<html lang="en">` thành `<html lang="vi">` và đổi `metadata` thành:

```ts
export const metadata: Metadata = {
  title: 'Route Tracker',
  description: 'Theo dõi lịch trình lái xe',
};
```

- [ ] **Step 9: Kiểm tra đăng nhập bằng tay**

Run: `npm run dev`, mở `http://localhost:3000/`.
Expected:
1. Tự chuyển sang `/login`.
2. Nhập email chủ chuyến → "Nếu email được phép, link đăng nhập đã được gửi…".
3. Mở hộp thư local tại `http://127.0.0.1:54324`, bấm link → quay về `/` (vẫn là trang mặc định của Next, Task 19 sẽ thay).
4. Nhập email lạ → cùng thông báo, nhưng hộp thư không có email mới.

- [ ] **Step 10: Typecheck và commit**

Run: `npm run typecheck`
Expected: không lỗi.

```bash
git add src scripts
git commit -m "feat(auth): magic link login restricted to OWNER_EMAILS"
```

---

### Task 13: Kiểu dòng CSDL, truy vấn và tạo chuyến

**Files:**
- Create: `src/lib/db/mappers.ts`, `src/lib/db/trips.ts`, `src/lib/trips/create.ts`
- Test: `src/lib/db/mappers.test.ts`

- [ ] **Step 1: Viết test thất bại `src/lib/db/mappers.test.ts`**

```ts
import { describe, expect, it } from 'vitest';
import { initialProgress } from '@/lib/progress/types';
import { toPositionRows, toProgressRow, toProgressState, toStopState, type StopRow } from './mappers';

describe('mappers', () => {
  it('StopRow → StopState', () => {
    const row: StopRow = {
      id: 's1', trip_id: 't1', seq: 2, name: 'A', lat: 10, lng: 106, planned_dwell_min: 15,
      route_index: 40, arrived_at: '2026-12-01T00:00:00+00:00', departed_at: null,
    };
    expect(toStopState(row)).toEqual({
      seq: 2, lat: 10, lng: 106, plannedDwellMin: 15, routeIndex: 40,
      arrivedAt: '2026-12-01T00:00:00+00:00', departedAt: null,
    });
  });

  it('ProgressState ↔ ProgressRow (làm tròn distance)', () => {
    const state = { ...initialProgress(), distanceDoneM: 1234.6, offRouteStreak: 2, lat: 10, lng: 106 };
    const row = toProgressRow('t1', state, '2026-12-01T00:00:00.000Z');
    expect(row.trip_id).toBe('t1');
    expect(row.distance_done_m).toBe(1235);
    expect(row.off_route_streak).toBe(2);
    expect(toProgressState(row)).toEqual({ ...state, distanceDoneM: 1235 });
  });

  it('AcceptedPosition → PositionRow', () => {
    const rows = toPositionRows('t1', [
      { lat: 10, lng: 106, speedKmh: 50, heading: 90, accuracyM: 5, recordedAt: '2026-12-01T00:00:00.000Z' },
    ]);
    expect(rows).toEqual([
      { trip_id: 't1', lat: 10, lng: 106, speed_kmh: 50, heading: 90, accuracy_m: 5, recorded_at: '2026-12-01T00:00:00.000Z' },
    ]);
  });
});
```

- [ ] **Step 2: Chạy test, xác nhận thất bại**

Run: `npx vitest run src/lib/db`
Expected: FAIL — không resolve được `./mappers`.

- [ ] **Step 3: Viết `src/lib/db/mappers.ts`** (thuần, không import `server-only`)

```ts
import type { AcceptedPosition, ProgressState, StopState } from '@/lib/progress/types';
import type { RouteResult } from '@/lib/routing/types';

export type TripStatus = 'planned' | 'active' | 'finished';

export interface TripRow {
  id: string;
  owner_id: string;
  title: string;
  source_url: string | null;
  status: TripStatus;
  share_token: string;
  planned_start_at: string | null;
  started_at: string | null;
  finished_at: string | null;
  route: RouteResult;
  total_distance_m: number;
  total_duration_s: number;
  created_at: string;
}

export interface StopRow {
  id: string;
  trip_id: string;
  seq: number;
  name: string;
  lat: number;
  lng: number;
  planned_dwell_min: number;
  route_index: number;
  arrived_at: string | null;
  departed_at: string | null;
}

export interface ProgressRow {
  trip_id: string;
  lat: number | null;
  lng: number | null;
  speed_kmh: number | null;
  heading: number | null;
  last_fix_at: string | null;
  distance_done_m: number;
  current_stop_seq: number | null;
  next_stop_seq: number | null;
  off_route: boolean;
  off_route_streak: number;
  eta_next_at: string | null;
  eta_final_at: string | null;
  updated_at: string;
}

export interface PositionRow {
  trip_id: string;
  lat: number;
  lng: number;
  speed_kmh: number | null;
  heading: number | null;
  accuracy_m: number | null;
  recorded_at: string;
}

export function toStopState(r: StopRow): StopState {
  return {
    seq: r.seq,
    lat: r.lat,
    lng: r.lng,
    plannedDwellMin: r.planned_dwell_min,
    routeIndex: r.route_index,
    arrivedAt: r.arrived_at,
    departedAt: r.departed_at,
  };
}

export function toProgressState(r: ProgressRow): ProgressState {
  return {
    lat: r.lat,
    lng: r.lng,
    speedKmh: r.speed_kmh,
    heading: r.heading,
    lastFixAt: r.last_fix_at,
    distanceDoneM: r.distance_done_m,
    currentStopSeq: r.current_stop_seq,
    nextStopSeq: r.next_stop_seq,
    offRoute: r.off_route,
    offRouteStreak: r.off_route_streak,
    etaNextAt: r.eta_next_at,
    etaFinalAt: r.eta_final_at,
  };
}

export function toProgressRow(tripId: string, s: ProgressState, updatedAt: string): ProgressRow {
  return {
    trip_id: tripId,
    lat: s.lat,
    lng: s.lng,
    speed_kmh: s.speedKmh,
    heading: s.heading,
    last_fix_at: s.lastFixAt,
    distance_done_m: Math.round(s.distanceDoneM),
    current_stop_seq: s.currentStopSeq,
    next_stop_seq: s.nextStopSeq,
    off_route: s.offRoute,
    off_route_streak: s.offRouteStreak,
    eta_next_at: s.etaNextAt,
    eta_final_at: s.etaFinalAt,
    updated_at: updatedAt,
  };
}

export function toPositionRows(tripId: string, accepted: AcceptedPosition[]): PositionRow[] {
  return accepted.map((p) => ({
    trip_id: tripId,
    lat: p.lat,
    lng: p.lng,
    speed_kmh: p.speedKmh,
    heading: p.heading,
    accuracy_m: p.accuracyM,
    recorded_at: p.recordedAt,
  }));
}
```

- [ ] **Step 4: Chạy test, xác nhận đạt**

Run: `npx vitest run src/lib/db`
Expected: PASS (3 tests).

- [ ] **Step 5: Viết `src/lib/db/trips.ts`**

```ts
import 'server-only';
import { isShareToken } from '@/lib/share-token';
import { createSupabaseAdmin } from '@/lib/supabase/admin';
import type { PositionRow, ProgressRow, StopRow, TripRow } from './mappers';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type Result<T> = { data: T | null; error: { message: string } | null };
function must<T>(r: Result<T>): T {
  if (r.error) throw new Error(r.error.message);
  return r.data as T;
}
const db = () => createSupabaseAdmin();

export type TripListItem = Pick<TripRow, 'id' | 'title' | 'status' | 'created_at' | 'started_at'>;
export type NewTripRow = Pick<
  TripRow,
  'owner_id' | 'title' | 'source_url' | 'planned_start_at' | 'share_token' | 'route' | 'total_distance_m' | 'total_duration_s'
>;
export type NewStopRow = Pick<StopRow, 'seq' | 'name' | 'lat' | 'lng' | 'planned_dwell_min' | 'route_index'>;

export async function listTrips(ownerId: string): Promise<TripListItem[]> {
  const rows = must<TripListItem[]>(
    await db()
      .from('trips')
      .select('id,title,status,created_at,started_at')
      .eq('owner_id', ownerId)
      .order('created_at', { ascending: false }),
  );
  return rows ?? [];
}

export async function getOwnedTrip(ownerId: string, tripId: string): Promise<TripRow | null> {
  if (!UUID_RE.test(tripId)) return null;
  return must<TripRow | null>(
    await db().from('trips').select('*').eq('id', tripId).eq('owner_id', ownerId).maybeSingle(),
  );
}

export async function getTripByToken(token: string): Promise<TripRow | null> {
  if (!isShareToken(token)) return null;
  return must<TripRow | null>(await db().from('trips').select('*').eq('share_token', token).maybeSingle());
}

export async function getStops(tripId: string): Promise<StopRow[]> {
  return must<StopRow[]>(await db().from('stops').select('*').eq('trip_id', tripId).order('seq')) ?? [];
}

export async function getProgress(tripId: string): Promise<ProgressRow | null> {
  return must<ProgressRow | null>(await db().from('trip_progress').select('*').eq('trip_id', tripId).maybeSingle());
}

export async function insertTrip(trip: NewTripRow, stops: NewStopRow[]): Promise<string> {
  const created = must<{ id: string }>(await db().from('trips').insert(trip).select('id').single());
  const { error } = await db()
    .from('stops')
    .insert(stops.map((s) => ({ ...s, trip_id: created.id })));
  if (error) {
    await db().from('trips').delete().eq('id', created.id);
    throw new Error(error.message);
  }
  return created.id;
}

/** planned → active. Trả false nếu chuyến không còn ở trạng thái planned. */
export async function markTripStarted(tripId: string, startedAt: string, progress: ProgressRow): Promise<boolean> {
  const updated = must<{ id: string }[]>(
    await db()
      .from('trips')
      .update({ status: 'active', started_at: startedAt })
      .eq('id', tripId)
      .eq('status', 'planned')
      .select('id'),
  );
  if (!updated?.length) return false;
  must(await db().from('stops').update({ arrived_at: startedAt }).eq('trip_id', tripId).eq('seq', 0));
  must(await db().from('trip_progress').upsert(progress));
  return true;
}

/** active → finished, xoá toàn bộ positions. Trả false nếu chuyến không đang chạy. */
export async function markTripFinished(tripId: string, finishedAt: string): Promise<boolean> {
  const updated = must<{ id: string }[]>(
    await db()
      .from('trips')
      .update({ status: 'finished', finished_at: finishedAt })
      .eq('id', tripId)
      .eq('status', 'active')
      .select('id'),
  );
  if (!updated?.length) return false;
  must(await db().from('positions').delete().eq('trip_id', tripId));
  return true;
}

export async function setShareToken(tripId: string, token: string): Promise<void> {
  must(await db().from('trips').update({ share_token: token }).eq('id', tripId));
}

export async function saveBatch(
  positions: PositionRow[],
  progress: ProgressRow,
  changedStops: Pick<StopRow, 'id' | 'arrived_at' | 'departed_at'>[],
): Promise<void> {
  if (positions.length) must(await db().from('positions').insert(positions));
  must(await db().from('trip_progress').upsert(progress));
  for (const s of changedStops) {
    must(await db().from('stops').update({ arrived_at: s.arrived_at, departed_at: s.departed_at }).eq('id', s.id));
  }
}
```

- [ ] **Step 6: Viết `src/lib/trips/create.ts`**

```ts
import 'server-only';
import { insertTrip } from '@/lib/db/trips';
import { stopRouteIndices } from '@/lib/routing/stop-index';
import type { RoutingProvider } from '@/lib/routing/types';
import { newShareToken } from '@/lib/share-token';
import type { CreateTripInput } from '@/lib/validation';

/** Gọi routing trước; lỗi routing thì không ghi gì vào CSDL (không có chuyến thiếu route). */
export async function createTrip(ownerId: string, input: CreateTripInput, provider: RoutingProvider): Promise<string> {
  const route = await provider.route(input.stops);
  const idx = stopRouteIndices(route);
  return insertTrip(
    {
      owner_id: ownerId,
      title: input.title,
      source_url: input.sourceUrl ?? null,
      planned_start_at: input.plannedStartAt ?? null,
      share_token: newShareToken(),
      route,
      total_distance_m: Math.round(route.totalDistanceM),
      total_duration_s: Math.round(route.totalDurationS),
    },
    input.stops.map((s, i) => ({
      seq: i,
      name: s.name,
      lat: s.lat,
      lng: s.lng,
      planned_dwell_min: s.plannedDwellMin,
      route_index: idx[i],
    })),
  );
}
```

- [ ] **Step 7: Typecheck và commit**

Run: `npm run typecheck && npm test`
Expected: không lỗi, test xanh.

```bash
git add src/lib/db src/lib/trips
git commit -m "feat(db): add row mappers, Supabase queries, and trip creation"
```

---

### Task 14: Snapshot cho người xem, định dạng và timeline

**Files:**
- Create: `src/lib/viewer/snapshot.ts`, `src/lib/viewer/format.ts`, `src/lib/viewer/timeline.ts`
- Test: `src/lib/viewer/snapshot.test.ts`, `src/lib/viewer/format.test.ts`, `src/lib/viewer/timeline.test.ts`

- [ ] **Step 1: Viết test thất bại**

`src/lib/viewer/format.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { durationText, hhmm, kmText, signalText } from './format';

describe('format', () => {
  it('hhmm theo giờ Việt Nam', () => {
    expect(hhmm('2026-12-01T01:05:00Z')).toBe('08:05');
    expect(hhmm('2026-12-01T16:30:00Z')).toBe('23:30');
  });
  it('kmText', () => {
    expect(kmText(12345)).toBe('12.3 km');
  });
  it('durationText', () => {
    expect(durationText(3900)).toBe('1 giờ 5 phút');
    expect(durationText(600)).toBe('10 phút');
  });
  it('signalText', () => {
    const now = Date.parse('2026-12-01T01:10:00Z');
    expect(signalText(null, now)).toEqual({ text: 'Chưa nhận được vị trí', lost: false });
    expect(signalText('2026-12-01T01:09:30Z', now)).toEqual({ text: 'Cập nhật 30 giây trước', lost: false });
    expect(signalText('2026-12-01T01:05:00Z', now)).toEqual({ text: 'Mất tín hiệu từ 08:05', lost: true });
  });
});
```

`src/lib/viewer/snapshot.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import type { ProgressRow, StopRow, TripRow } from '@/lib/db/mappers';
import { at, makeLineRoute, START } from '@/lib/progress/test-helpers';
import { buildViewerSnapshot } from './snapshot';

const route = makeLineRoute();
const trip = (over: Partial<TripRow> = {}): TripRow => ({
  id: 't1', owner_id: 'o1', title: 'Test', source_url: null, status: 'active', share_token: 'x'.repeat(22),
  planned_start_at: null, started_at: START, finished_at: null, route,
  total_distance_m: Math.round(route.totalDistanceM), total_duration_s: Math.round(route.totalDurationS),
  created_at: START, ...over,
});
const stopRow = (seq: number, lng: number, routeIndex: number, dwell: number): StopRow => ({
  id: `s${seq}`, trip_id: 't1', seq, name: `Điểm ${seq}`, lat: 10, lng, planned_dwell_min: dwell,
  route_index: routeIndex, arrived_at: seq === 0 ? START : null, departed_at: seq === 0 ? at(30) : null,
});
const stops = [stopRow(0, 106, 0, 0), stopRow(1, 106.05, 5, 15), stopRow(2, 106.1, 10, 0)];
const progress: ProgressRow = {
  trip_id: 't1', lat: 10, lng: 106.02, speed_kmh: 72, heading: 90, last_fix_at: at(100),
  distance_done_m: 2190, current_stop_seq: null, next_stop_seq: 1, off_route: false, off_route_streak: 0,
  eta_next_at: at(264), eta_final_at: at(1438), updated_at: at(100),
};

describe('buildViewerSnapshot', () => {
  it('planned: không có progress, không có ETA', () => {
    const s = buildViewerSnapshot(trip({ status: 'planned', started_at: null }), stops, null);
    expect(s.progress).toBeNull();
    expect(s.stops.every((x) => x.etaAt === null)).toBe(true);
  });

  it('active: có vị trí và ETA cho các điểm từ next trở đi', () => {
    const s = buildViewerSnapshot(trip(), stops, progress);
    expect(s.progress?.lat).toBe(10);
    expect(s.stops[0].etaAt).toBeNull();
    expect(s.stops[1].etaAt).not.toBeNull();
    expect(s.stops[2].etaAt).not.toBeNull();
    expect(s).not.toHaveProperty('route');
  });

  it('finished: ẩn vị trí, giữ quãng đã đi, không ETA', () => {
    const s = buildViewerSnapshot(trip({ status: 'finished', finished_at: at(5000) }), stops, progress);
    expect(s.progress).toMatchObject({ lat: null, lng: null, speedKmh: null, heading: null, distanceDoneM: 2190 });
    expect(s.stops.every((x) => x.etaAt === null)).toBe(true);
  });
});
```

`src/lib/viewer/timeline.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import type { ViewerSnapshot, ViewerStop } from './snapshot';
import { stopStatusText } from './timeline';

const stop = (over: Partial<ViewerStop>): ViewerStop => ({
  seq: 1, name: 'A', lat: 10, lng: 106, plannedDwellMin: 15, arrivedAt: null, departedAt: null, etaAt: null, ...over,
});
const snap = (over: Partial<ViewerSnapshot>): ViewerSnapshot => ({
  title: 'T', status: 'active', plannedStartAt: null, startedAt: '2026-12-01T00:00:00Z', finishedAt: null,
  totalDistanceM: 1000, totalDurationS: 100, stops: [],
  progress: {
    lat: 10, lng: 106, speedKmh: 0, heading: null, lastFixAt: null, distanceDoneM: 0,
    currentStopSeq: null, nextStopSeq: 1, offRoute: false, etaNextAt: null, etaFinalAt: null,
  },
  ...over,
});

describe('stopStatusText', () => {
  it('chưa khởi hành', () => {
    expect(stopStatusText(stop({}), snap({ status: 'planned', progress: null }))).toBe('Chưa khởi hành');
  });
  it('đang nghỉ', () => {
    const s = snap({});
    s.progress!.currentStopSeq = 1;
    expect(stopStatusText(stop({ arrivedAt: '2026-12-01T01:05:00Z' }), s)).toBe('Đang nghỉ từ 08:05');
  });
  it('đã qua', () => {
    expect(
      stopStatusText(stop({ arrivedAt: '2026-12-01T01:05:00Z', departedAt: '2026-12-01T01:20:00Z' }), snap({})),
    ).toBe('Đã qua lúc 08:05');
  });
  it('đã đến (điểm cuối hoặc chuyến đã kết thúc)', () => {
    expect(stopStatusText(stop({ arrivedAt: '2026-12-01T01:05:00Z' }), snap({ status: 'finished' }))).toBe(
      'Đã đến lúc 08:05',
    );
  });
  it('dự kiến', () => {
    expect(stopStatusText(stop({ etaAt: '2026-12-01T02:00:00Z' }), snap({}))).toBe('Dự kiến 09:00');
  });
  it('bị bỏ qua', () => {
    const s = snap({});
    s.progress!.nextStopSeq = 2;
    expect(stopStatusText(stop({}), s)).toBe('Đã bỏ qua');
  });
});
```

- [ ] **Step 2: Chạy test, xác nhận thất bại**

Run: `npx vitest run src/lib/viewer`
Expected: FAIL — không resolve được các module.

- [ ] **Step 3: Viết `src/lib/viewer/format.ts`**

```ts
const HM = new Intl.DateTimeFormat('en-GB', {
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
  timeZone: 'Asia/Ho_Chi_Minh',
});

export const hhmm = (iso: string) => HM.format(new Date(iso));

export const kmText = (m: number) => `${(m / 1000).toFixed(1)} km`;

export function durationText(seconds: number): string {
  const total = Math.max(0, Math.round(seconds / 60));
  const h = Math.floor(total / 60);
  const m = total % 60;
  return h ? `${h} giờ ${m} phút` : `${m} phút`;
}

export const SIGNAL_LOST_S = 180;

export function signalText(lastFixAt: string | null, nowMs: number): { text: string; lost: boolean } {
  if (!lastFixAt) return { text: 'Chưa nhận được vị trí', lost: false };
  const age = Math.max(0, Math.round((nowMs - Date.parse(lastFixAt)) / 1000));
  if (age > SIGNAL_LOST_S) return { text: `Mất tín hiệu từ ${hhmm(lastFixAt)}`, lost: true };
  return { text: `Cập nhật ${age} giây trước`, lost: false };
}
```

- [ ] **Step 4: Viết `src/lib/viewer/snapshot.ts`**

```ts
import { toProgressState, toStopState, type ProgressRow, type StopRow, type TripRow, type TripStatus } from '@/lib/db/mappers';
import { computeStopEtas } from '@/lib/progress/eta';
import { makeRouteContext } from '@/lib/progress/route-context';

export interface ViewerStop {
  seq: number;
  name: string;
  lat: number;
  lng: number;
  plannedDwellMin: number;
  arrivedAt: string | null;
  departedAt: string | null;
  etaAt: string | null;
}

export interface ViewerProgress {
  lat: number | null;
  lng: number | null;
  speedKmh: number | null;
  heading: number | null;
  lastFixAt: string | null;
  distanceDoneM: number;
  currentStopSeq: number | null;
  nextStopSeq: number | null;
  offRoute: boolean;
  etaNextAt: string | null;
  etaFinalAt: string | null;
}

/** Dữ liệu công khai cho trang người thân. Không chứa route geometry (gửi riêng một lần). */
export interface ViewerSnapshot {
  title: string;
  status: TripStatus;
  plannedStartAt: string | null;
  startedAt: string | null;
  finishedAt: string | null;
  totalDistanceM: number;
  totalDurationS: number;
  stops: ViewerStop[];
  progress: ViewerProgress | null;
}

export function buildViewerSnapshot(trip: TripRow, stops: StopRow[], progress: ProgressRow | null): ViewerSnapshot {
  const base = {
    title: trip.title,
    status: trip.status,
    plannedStartAt: trip.planned_start_at,
    startedAt: trip.started_at,
    finishedAt: trip.finished_at,
    totalDistanceM: trip.total_distance_m,
    totalDurationS: trip.total_duration_s,
  };
  const viewerStops = (etas: Record<number, string>): ViewerStop[] =>
    stops.map((s) => ({
      seq: s.seq,
      name: s.name,
      lat: s.lat,
      lng: s.lng,
      plannedDwellMin: s.planned_dwell_min,
      arrivedAt: s.arrived_at,
      departedAt: s.departed_at,
      etaAt: etas[s.seq] ?? null,
    }));

  if (trip.status === 'planned' || !progress) return { ...base, stops: viewerStops({}), progress: null };

  if (trip.status === 'finished') {
    return {
      ...base,
      stops: viewerStops({}),
      progress: {
        lat: null,
        lng: null,
        speedKmh: null,
        heading: null,
        lastFixAt: progress.last_fix_at,
        distanceDoneM: progress.distance_done_m,
        currentStopSeq: null,
        nextStopSeq: null,
        offRoute: false,
        etaNextAt: null,
        etaFinalAt: null,
      },
    };
  }

  const state = toProgressState(progress);
  const nowIso = progress.last_fix_at ?? trip.started_at ?? new Date().toISOString();
  const etas = computeStopEtas(makeRouteContext(trip.route), stops.map(toStopState), state, nowIso);
  return {
    ...base,
    stops: viewerStops(etas),
    progress: {
      lat: state.lat,
      lng: state.lng,
      speedKmh: state.speedKmh,
      heading: state.heading,
      lastFixAt: state.lastFixAt,
      distanceDoneM: state.distanceDoneM,
      currentStopSeq: state.currentStopSeq,
      nextStopSeq: state.nextStopSeq,
      offRoute: state.offRoute,
      etaNextAt: state.etaNextAt,
      etaFinalAt: state.etaFinalAt,
    },
  };
}
```

- [ ] **Step 5: Viết `src/lib/viewer/timeline.ts`**

```ts
import { hhmm } from './format';
import type { ViewerSnapshot, ViewerStop } from './snapshot';

export function stopStatusText(stop: ViewerStop, snap: ViewerSnapshot): string {
  if (snap.status === 'planned') return 'Chưa khởi hành';
  const p = snap.progress;
  if (snap.status === 'active' && p?.currentStopSeq === stop.seq && stop.arrivedAt) {
    return `Đang nghỉ từ ${hhmm(stop.arrivedAt)}`;
  }
  if (stop.arrivedAt && stop.departedAt) return `Đã qua lúc ${hhmm(stop.arrivedAt)}`;
  if (stop.arrivedAt) return `Đã đến lúc ${hhmm(stop.arrivedAt)}`;
  if (stop.departedAt) return `Đã qua lúc ${hhmm(stop.departedAt)}`;
  if (stop.etaAt) return `Dự kiến ${hhmm(stop.etaAt)}`;
  if (snap.status === 'finished' || p?.nextStopSeq === null || (p && p.nextStopSeq! > stop.seq)) {
    return 'Đã bỏ qua';
  }
  return '—';
}
```

- [ ] **Step 6: Chạy test, xác nhận đạt**

Run: `npx vitest run src/lib/viewer`
Expected: PASS (4 + 3 + 6 tests).

- [ ] **Step 7: Commit**

```bash
git add src/lib/viewer
git commit -m "feat(viewer): build public trip snapshot, formatting and timeline text"
```

---

### Task 15: Helper HTTP, broadcast, API đọc link và tạo chuyến

**Files:**
- Create: `src/lib/http.ts`, `src/lib/realtime/channel.ts`, `src/lib/realtime/broadcast.ts`, `src/lib/auth/trip-guard.ts`, `src/lib/trips/publish.ts`, `src/app/api/trips/parse/route.ts`, `src/app/api/trips/route.ts`

- [ ] **Step 1: Tạo `src/lib/http.ts`**

```ts
import { NextResponse } from 'next/server';
import type { ZodError } from 'zod';

export const json = (data: unknown, status = 200) =>
  NextResponse.json(data, { status, headers: { 'Cache-Control': 'no-store' } });

export const errorJson = (status: number, message: string, extra: Record<string, unknown> = {}) =>
  json({ message, ...extra }, status);

export const unauthorized = () => errorJson(401, 'Chưa đăng nhập');
export const notFound = () => errorJson(404, 'Không tìm thấy');
export const invalid = (e: ZodError) => errorJson(400, 'Dữ liệu không hợp lệ', { issues: e.issues });

export async function readJson(req: Request): Promise<unknown> {
  try {
    return await req.json();
  } catch {
    return null;
  }
}
```

- [ ] **Step 2: Tạo `src/lib/realtime/channel.ts` và `src/lib/realtime/broadcast.ts`**

`src/lib/realtime/channel.ts`:

```ts
export const SNAPSHOT_EVENT = 'snapshot';
export const channelName = (shareToken: string) => `trip:${shareToken}`;
```

`src/lib/realtime/broadcast.ts`:

```ts
import 'server-only';
import { publicEnv, requireServerEnv } from '@/lib/env';
import type { ViewerSnapshot } from '@/lib/viewer/snapshot';
import { channelName, SNAPSHOT_EVENT } from './channel';

/** Gửi snapshot qua REST của Supabase Realtime. Lỗi chỉ ghi log: người xem còn polling dự phòng. */
export async function broadcastSnapshot(shareToken: string, snapshot: ViewerSnapshot): Promise<void> {
  const key = requireServerEnv('SUPABASE_SERVICE_ROLE_KEY');
  try {
    const res = await fetch(`${publicEnv.supabaseUrl}/realtime/v1/api/broadcast`, {
      method: 'POST',
      headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        messages: [{ topic: channelName(shareToken), event: SNAPSHOT_EVENT, payload: snapshot }],
      }),
    });
    if (!res.ok) console.error('broadcast thất bại', res.status, await res.text());
  } catch (e) {
    console.error('broadcast lỗi mạng', e);
  }
}
```

- [ ] **Step 3: Tạo `src/lib/auth/trip-guard.ts` và `src/lib/trips/publish.ts`**

`src/lib/auth/trip-guard.ts`:

```ts
import 'server-only';
import type { TripRow } from '@/lib/db/mappers';
import { getOwnedTrip } from '@/lib/db/trips';
import { notFound, unauthorized } from '@/lib/http';
import { getOwner, type Owner } from './get-owner';

export type Guarded = { ok: true; owner: Owner; trip: TripRow } | { ok: false; response: Response };

export async function guardOwnedTrip(tripId: string): Promise<Guarded> {
  const owner = await getOwner();
  if (!owner) return { ok: false, response: unauthorized() };
  const trip = await getOwnedTrip(owner.id, tripId);
  if (!trip) return { ok: false, response: notFound() };
  return { ok: true, owner, trip };
}
```

`src/lib/trips/publish.ts`:

```ts
import 'server-only';
import type { TripRow } from '@/lib/db/mappers';
import { getProgress, getStops } from '@/lib/db/trips';
import { broadcastSnapshot } from '@/lib/realtime/broadcast';
import { buildViewerSnapshot } from '@/lib/viewer/snapshot';

/** Dựng lại snapshot từ CSDL và broadcast. `trip` phải là trạng thái mới nhất. */
export async function publishSnapshot(trip: TripRow): Promise<void> {
  const [stops, progress] = await Promise.all([getStops(trip.id), getProgress(trip.id)]);
  await broadcastSnapshot(trip.share_token, buildViewerSnapshot(trip, stops, progress));
}
```

- [ ] **Step 4: Tạo `src/app/api/trips/parse/route.ts`**

```ts
import { getOwner } from '@/lib/auth/get-owner';
import { PARSE_ERROR_MESSAGES, resolveGoogleMapsLink } from '@/lib/gmaps-link';
import { errorJson, invalid, json, readJson, unauthorized } from '@/lib/http';
import { parseLinkBody } from '@/lib/validation';

export async function POST(req: Request) {
  const owner = await getOwner();
  if (!owner) return unauthorized();
  const body = parseLinkBody.safeParse(await readJson(req));
  if (!body.success) return invalid(body.error);

  const result = await resolveGoogleMapsLink(body.data.url);
  if (!result.ok) {
    const { code, stops } = result.error;
    const message = PARSE_ERROR_MESSAGES[code] + (stops?.length ? ` ${stops.join('; ')}` : '');
    return errorJson(400, message, { error: result.error });
  }
  return json({ stops: result.stops });
}
```

- [ ] **Step 5: Tạo `src/app/api/trips/route.ts`**

```ts
import { getOwner } from '@/lib/auth/get-owner';
import { errorJson, invalid, json, readJson, unauthorized } from '@/lib/http';
import { getRoutingProvider } from '@/lib/routing/provider';
import { RoutingError } from '@/lib/routing/types';
import { createTrip } from '@/lib/trips/create';
import { createTripBody } from '@/lib/validation';

export async function POST(req: Request) {
  const owner = await getOwner();
  if (!owner) return unauthorized();
  const body = createTripBody.safeParse(await readJson(req));
  if (!body.success) return invalid(body.error);

  try {
    const id = await createTrip(owner.id, body.data, getRoutingProvider());
    return json({ id }, 201);
  } catch (e) {
    if (e instanceof RoutingError) {
      return errorJson(502, `Không tính được đường đi (${e.message}). Hãy thử lại.`);
    }
    throw e;
  }
}
```

- [ ] **Step 6: Kiểm tra**

Run: `npm run typecheck`
Expected: không lỗi.

Run (khi `npm run dev` đang chạy):

```bash
curl -s -o /dev/null -w "%{http_code}\n" -X POST http://localhost:3000/api/trips/parse -H "Content-Type: application/json" -d "{\"url\":\"x\"}"
```

Expected: `401`

- [ ] **Step 7: Commit**

```bash
git add src/lib/http.ts src/lib/realtime src/lib/auth/trip-guard.ts src/lib/trips/publish.ts src/app/api/trips
git commit -m "feat(api): parse Google Maps link and create trip endpoints"
```

---

### Task 16: API bắt đầu, kết thúc chuyến, tạo lại link chia sẻ

**Files:**
- Create: `src/app/api/trips/[id]/start/route.ts`, `src/app/api/trips/[id]/finish/route.ts`, `src/app/api/trips/[id]/share-token/route.ts`

- [ ] **Step 1: Tạo `src/app/api/trips/[id]/start/route.ts`**

```ts
import { guardOwnedTrip } from '@/lib/auth/trip-guard';
import { toProgressRow } from '@/lib/db/mappers';
import { markTripStarted } from '@/lib/db/trips';
import { errorJson, json } from '@/lib/http';
import { initialProgress } from '@/lib/progress/types';
import { publishSnapshot } from '@/lib/trips/publish';

export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const g = await guardOwnedTrip(id);
  if (!g.ok) return g.response;
  if (g.trip.status !== 'planned') return errorJson(409, 'Chuyến đã bắt đầu hoặc đã kết thúc.');

  const now = new Date().toISOString();
  const started = await markTripStarted(id, now, toProgressRow(id, initialProgress(), now));
  if (!started) return errorJson(409, 'Chuyến đã bắt đầu hoặc đã kết thúc.');

  await publishSnapshot({ ...g.trip, status: 'active', started_at: now });
  return json({ ok: true, startedAt: now });
}
```

- [ ] **Step 2: Tạo `src/app/api/trips/[id]/finish/route.ts`**

```ts
import { guardOwnedTrip } from '@/lib/auth/trip-guard';
import { markTripFinished } from '@/lib/db/trips';
import { errorJson, json } from '@/lib/http';
import { publishSnapshot } from '@/lib/trips/publish';

export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const g = await guardOwnedTrip(id);
  if (!g.ok) return g.response;
  if (g.trip.status !== 'active') return errorJson(409, 'Chuyến không ở trạng thái đang chạy.');

  const now = new Date().toISOString();
  const finished = await markTripFinished(id, now);
  if (!finished) return errorJson(409, 'Chuyến không ở trạng thái đang chạy.');

  await publishSnapshot({ ...g.trip, status: 'finished', finished_at: now });
  return json({ ok: true, finishedAt: now });
}
```

- [ ] **Step 3: Tạo `src/app/api/trips/[id]/share-token/route.ts`**

```ts
import { guardOwnedTrip } from '@/lib/auth/trip-guard';
import { setShareToken } from '@/lib/db/trips';
import { json } from '@/lib/http';
import { newShareToken } from '@/lib/share-token';

export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const g = await guardOwnedTrip(id);
  if (!g.ok) return g.response;
  const shareToken = newShareToken();
  await setShareToken(id, shareToken);
  return json({ shareToken });
}
```

- [ ] **Step 4: Typecheck và commit**

Run: `npm run typecheck`
Expected: không lỗi.

```bash
git add src/app/api/trips
git commit -m "feat(api): start, finish, and regenerate share token endpoints"
```

---

### Task 17: API nhận vị trí và API công khai cho người xem

**Files:**
- Create: `src/lib/api-types.ts`, `src/app/api/trips/[id]/positions/route.ts`, `src/app/api/t/[token]/route.ts`

- [ ] **Step 1: Tạo `src/lib/api-types.ts`**

```ts
import type { ProgressState } from '@/lib/progress/types';

export interface PositionsResponse {
  accepted: number;
  progress: ProgressState;
  nextStop: { seq: number; name: string; remainingM: number } | null;
  atFinalStop: boolean;
}
```

- [ ] **Step 2: Tạo `src/app/api/trips/[id]/positions/route.ts`**

```ts
import type { PositionsResponse } from '@/lib/api-types';
import { guardOwnedTrip } from '@/lib/auth/trip-guard';
import { toPositionRows, toProgressRow, toProgressState, toStopState } from '@/lib/db/mappers';
import { getProgress, getStops, saveBatch } from '@/lib/db/trips';
import { errorJson, invalid, json, readJson } from '@/lib/http';
import { processBatch } from '@/lib/progress/process-batch';
import { makeRouteContext } from '@/lib/progress/route-context';
import { initialProgress } from '@/lib/progress/types';
import { broadcastSnapshot } from '@/lib/realtime/broadcast';
import { positionsBody } from '@/lib/validation';
import { buildViewerSnapshot } from '@/lib/viewer/snapshot';

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const g = await guardOwnedTrip(id);
  if (!g.ok) return g.response;
  if (g.trip.status !== 'active') return errorJson(409, 'Chuyến không ở trạng thái đang chạy.');

  const body = positionsBody.safeParse(await readJson(req));
  if (!body.success) return invalid(body.error);

  const [stopRows, progressRow] = await Promise.all([getStops(id), getProgress(id)]);
  const ctx = makeRouteContext(g.trip.route);
  const result = processBatch(
    ctx,
    stopRows.map(toStopState),
    progressRow ? toProgressState(progressRow) : initialProgress(),
    body.data.positions,
  );

  if (result.accepted.length > 0) {
    const newProgress = toProgressRow(id, result.state, new Date().toISOString());
    const newStops = stopRows.map((r) => ({
      ...r,
      arrived_at: result.stops[r.seq].arrivedAt,
      departed_at: result.stops[r.seq].departedAt,
    }));
    await saveBatch(
      toPositionRows(id, result.accepted),
      newProgress,
      newStops.filter((s) => result.changedStopSeqs.includes(s.seq)),
    );
    await broadcastSnapshot(g.trip.share_token, buildViewerSnapshot(g.trip, newStops, newProgress));
  }

  const next = result.state.nextStopSeq;
  const response: PositionsResponse = {
    accepted: result.accepted.length,
    progress: result.state,
    nextStop:
      next === null
        ? null
        : {
            seq: next,
            name: stopRows[next].name,
            remainingM: Math.max(0, Math.round(ctx.cumDist[stopRows[next].route_index] - result.state.distanceDoneM)),
          },
    atFinalStop: result.state.currentStopSeq === stopRows.length - 1,
  };
  return json(response);
}
```

- [ ] **Step 3: Tạo `src/app/api/t/[token]/route.ts`**

```ts
import { getProgress, getStops, getTripByToken } from '@/lib/db/trips';
import { json, notFound } from '@/lib/http';
import { buildViewerSnapshot } from '@/lib/viewer/snapshot';

export async function GET(_req: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const trip = await getTripByToken(token);
  if (!trip) return notFound();
  const [stops, progress] = await Promise.all([getStops(trip.id), getProgress(trip.id)]);
  const res = json(buildViewerSnapshot(trip, stops, progress));
  res.headers.set('X-Robots-Tag', 'noindex');
  return res;
}
```

- [ ] **Step 4: Kiểm tra**

Run: `npm run typecheck`
Expected: không lỗi.

Run (khi `npm run dev` đang chạy):

```bash
curl -s -o /dev/null -w "%{http_code}\n" http://localhost:3000/api/t/AAAAAAAAAAAAAAAAAAAAAA
curl -s -o /dev/null -w "%{http_code}\n" -X POST http://localhost:3000/api/trips/00000000-0000-0000-0000-000000000000/positions
```

Expected: `404` rồi `401`.

- [ ] **Step 5: Commit**

```bash
git add src/lib/api-types.ts src/app/api
git commit -m "feat(api): ingest GPS position batches and public viewer snapshot"
```

---

### Task 18: Component bản đồ

**Files:**
- Create: `src/components/TripMap.tsx`, `src/components/TripMapLazy.tsx`
- Modify: `src/app/globals.css`

- [ ] **Step 1: Tạo `src/components/TripMap.tsx`**

```tsx
'use client';

import maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { useEffect, useRef, useState } from 'react';
import type { LngLat } from '@/lib/types';

export interface MapStop {
  seq: number;
  name: string;
  lat: number;
  lng: number;
}

export interface CarPosition {
  lat: number;
  lng: number;
  heading: number | null;
}

interface Props {
  /** null = chưa có tuyến, nối thẳng các điểm dừng */
  geometry: LngLat[] | null;
  stops: MapStop[];
  car: CarPosition | null;
  className?: string;
}

const STYLE_URL = 'https://tiles.openfreemap.org/styles/liberty';
const CAR_SVG =
  '<svg viewBox="0 0 24 24" width="28" height="28"><path d="M12 2 L20 21 L12 17 L4 21 Z" fill="#dc2626" stroke="#fff" stroke-width="1.5"/></svg>';

export function TripMap({ geometry, stops, car, className }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const stopMarkers = useRef<maplibregl.Marker[]>([]);
  const carMarker = useRef<maplibregl.Marker | null>(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    const map = new maplibregl.Map({
      container: containerRef.current!,
      style: STYLE_URL,
      center: [106.7, 10.8],
      zoom: 5,
    });
    map.addControl(new maplibregl.NavigationControl(), 'top-right');
    map.on('load', () => setLoaded(true));
    mapRef.current = map;
    return () => {
      map.remove();
      mapRef.current = null;
      carMarker.current = null;
      stopMarkers.current = [];
    };
  }, []);

  // Tuyến đường + căn khung
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !loaded) return;
    const coords: LngLat[] = geometry ?? stops.map((s) => [s.lng, s.lat]);
    const data: GeoJSON.Feature<GeoJSON.LineString> = {
      type: 'Feature',
      properties: {},
      geometry: { type: 'LineString', coordinates: coords },
    };
    const src = map.getSource('route') as maplibregl.GeoJSONSource | undefined;
    if (src) {
      src.setData(data);
    } else {
      map.addSource('route', { type: 'geojson', data });
      map.addLayer({
        id: 'route',
        type: 'line',
        source: 'route',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': '#2563eb', 'line-width': 5, 'line-opacity': 0.8 },
      });
    }
    if (coords.length > 0) {
      const bounds = coords.reduce(
        (b, c) => b.extend(c),
        new maplibregl.LngLatBounds(coords[0], coords[0]),
      );
      map.fitBounds(bounds, { padding: 40, duration: 0, maxZoom: 14 });
    }
  }, [geometry, stops, loaded]);

  // Marker điểm dừng
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    stopMarkers.current.forEach((m) => m.remove());
    stopMarkers.current = stops.map((s) => {
      const el = document.createElement('div');
      el.className = 'stop-marker';
      el.textContent = String(s.seq + 1);
      return new maplibregl.Marker({ element: el })
        .setLngLat([s.lng, s.lat])
        .setPopup(new maplibregl.Popup({ offset: 14 }).setText(s.name))
        .addTo(map);
    });
  }, [stops, loaded]);

  // Marker xe
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (!car) {
      carMarker.current?.remove();
      carMarker.current = null;
      return;
    }
    if (!carMarker.current) {
      const el = document.createElement('div');
      el.className = 'car-marker';
      el.innerHTML = CAR_SVG;
      carMarker.current = new maplibregl.Marker({ element: el, rotationAlignment: 'map' })
        .setLngLat([car.lng, car.lat])
        .addTo(map);
    }
    carMarker.current.setLngLat([car.lng, car.lat]).setRotation(car.heading ?? 0);
  }, [car, loaded]);

  return <div ref={containerRef} data-testid="trip-map" className={className ?? 'h-80 w-full rounded'} />;
}
```

- [ ] **Step 2: Tạo `src/components/TripMapLazy.tsx`** (MapLibre cần `window`, không render phía server)

```tsx
'use client';

import dynamic from 'next/dynamic';

export const TripMapLazy = dynamic(() => import('./TripMap').then((m) => m.TripMap), {
  ssr: false,
  loading: () => <div className="h-80 w-full animate-pulse rounded bg-slate-200" />,
});
```

- [ ] **Step 3: Thêm CSS marker vào cuối `src/app/globals.css`**

```css
.stop-marker {
  width: 26px;
  height: 26px;
  border-radius: 9999px;
  background: #1e293b;
  color: #fff;
  font: 600 13px/22px system-ui, sans-serif;
  text-align: center;
  border: 2px solid #fff;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.4);
  cursor: pointer;
}
.car-marker {
  width: 28px;
  height: 28px;
}
```

- [ ] **Step 4: Typecheck và commit**

Run: `npm run typecheck`
Expected: không lỗi.

```bash
git add src/components src/app/globals.css
git commit -m "feat(ui): MapLibre trip map with route, stop markers and car marker"
```

---

### Task 19: Bảng điều khiển và trang chi tiết chuyến

**Files:**
- Create: `src/lib/labels.ts`, `src/app/trips/[id]/page.tsx`, `src/app/trips/[id]/ShareControls.tsx`
- Modify (thay toàn bộ): `src/app/page.tsx`

- [ ] **Step 1: Tạo `src/lib/labels.ts`**

```ts
import type { TripStatus } from '@/lib/db/mappers';

export const STATUS_LABELS: Record<TripStatus, string> = {
  planned: 'Chưa đi',
  active: 'Đang chạy',
  finished: 'Đã xong',
};

export const DATE_FMT = new Intl.DateTimeFormat('vi-VN', { dateStyle: 'medium', timeZone: 'Asia/Ho_Chi_Minh' });
```

- [ ] **Step 2: Thay `src/app/page.tsx`**

```tsx
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { signOut } from '@/app/login/actions';
import { getOwner } from '@/lib/auth/get-owner';
import { listTrips } from '@/lib/db/trips';
import { DATE_FMT, STATUS_LABELS } from '@/lib/labels';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  const owner = await getOwner();
  if (!owner) redirect('/login');
  const trips = await listTrips(owner.id);

  return (
    <main className="mx-auto max-w-2xl space-y-4 p-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold">Chuyến đi</h1>
        <Link href="/trips/new" className="btn-primary">
          Tạo chuyến
        </Link>
      </div>
      {trips.length === 0 ? (
        <p>Chưa có chuyến nào.</p>
      ) : (
        <ul className="divide-y">
          {trips.map((t) => (
            <li key={t.id} className="py-2">
              <Link href={`/trips/${t.id}`} className="font-medium text-blue-700">
                {t.title}
              </Link>
              <span className="ml-2 text-sm text-slate-500">
                {STATUS_LABELS[t.status]} · {DATE_FMT.format(new Date(t.created_at))}
              </span>
            </li>
          ))}
        </ul>
      )}
      <form action={signOut}>
        <button className="text-sm text-slate-500 underline">Đăng xuất</button>
      </form>
    </main>
  );
}
```

- [ ] **Step 3: Tạo `src/app/trips/[id]/ShareControls.tsx`**

```tsx
'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';

export function ShareControls({ tripId, shareUrl }: { tripId: string; shareUrl: string }) {
  const router = useRouter();
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);

  const copy = async () => {
    await navigator.clipboard.writeText(shareUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const regenerate = async () => {
    if (!confirm('Link cũ sẽ không dùng được nữa. Tiếp tục?')) return;
    setBusy(true);
    await fetch(`/api/trips/${tripId}/share-token`, { method: 'POST' });
    setBusy(false);
    router.refresh();
  };

  return (
    <section className="space-y-2">
      <span className="label">Link cho người thân</span>
      <input readOnly value={shareUrl} data-testid="share-url" className="input w-full" />
      <div className="flex gap-2">
        <button onClick={copy} className="btn-secondary">
          {copied ? 'Đã copy' : 'Copy link chia sẻ'}
        </button>
        <button onClick={regenerate} disabled={busy} className="btn-secondary">
          Tạo lại link chia sẻ
        </button>
      </div>
    </section>
  );
}
```

- [ ] **Step 4: Tạo `src/app/trips/[id]/page.tsx`**

```tsx
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { getOwner } from '@/lib/auth/get-owner';
import { getOwnedTrip, getStops } from '@/lib/db/trips';
import { publicEnv } from '@/lib/env';
import { STATUS_LABELS } from '@/lib/labels';
import { durationText, kmText } from '@/lib/viewer/format';
import { ShareControls } from './ShareControls';

export const dynamic = 'force-dynamic';

export default async function TripPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const owner = await getOwner();
  if (!owner) redirect('/login');
  const trip = await getOwnedTrip(owner.id, id);
  if (!trip) notFound();
  const stops = await getStops(id);
  const shareUrl = `${publicEnv.appUrl}/t/${trip.share_token}`;

  return (
    <main className="mx-auto max-w-2xl space-y-6 p-4">
      <Link href="/" className="text-sm text-blue-700">
        ← Danh sách chuyến
      </Link>
      <div>
        <h1 className="text-xl font-semibold">{trip.title}</h1>
        <p className="text-sm text-slate-500">
          {STATUS_LABELS[trip.status]} · {kmText(trip.total_distance_m)} · {durationText(trip.total_duration_s)} chạy xe
        </p>
      </div>
      <ShareControls tripId={id} shareUrl={shareUrl} />
      {trip.status !== 'finished' && (
        <Link href={`/trips/${id}/drive`} className="btn-primary inline-block">
          Mở trang tài xế
        </Link>
      )}
      <ol className="space-y-1">
        {stops.map((s) => (
          <li key={s.id}>
            {s.seq + 1}. {s.name}
            {s.planned_dwell_min > 0 && <span className="text-slate-500"> (nghỉ {s.planned_dwell_min} phút)</span>}
          </li>
        ))}
      </ol>
    </main>
  );
}
```

- [ ] **Step 5: Kiểm tra và commit**

Run: `npm run typecheck`, rồi `npm run dev`, đăng nhập.
Expected: `/` hiện "Chuyến đi", "Chưa có chuyến nào.", nút "Tạo chuyến".

```bash
git add src/lib/labels.ts src/app/page.tsx src/app/trips
git commit -m "feat(ui): dashboard and trip detail page with share link controls"
```

---

### Task 20: Trang tạo chuyến

**Files:**
- Create: `src/app/trips/new/page.tsx`, `src/app/trips/new/NewTripForm.tsx`

- [ ] **Step 1: Tạo `src/app/trips/new/NewTripForm.tsx`**

```tsx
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
    const res = await fetch('/api/trips/parse', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url }),
    });
    const body = await res.json().catch(() => ({}));
    setBusy(false);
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
    const res = await fetch('/api/trips', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const body = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) {
      setError(body.message ?? 'Không tạo được chuyến.');
      return;
    }
    router.push(`/trips/${body.id}`);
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
```

- [ ] **Step 2: Tạo `src/app/trips/new/page.tsx`**

```tsx
import { NewTripForm } from './NewTripForm';

export default function NewTripPage() {
  return (
    <main className="mx-auto max-w-3xl space-y-4 p-4">
      <h1 className="text-xl font-semibold">Tạo chuyến</h1>
      <NewTripForm />
    </main>
  );
}
```

- [ ] **Step 3: Kiểm tra bằng tay**

Run: `npm run dev`, vào `/trips/new`, dán `https://maps.app.goo.gl/VwHYsgi3VkJEBJX4A`, bấm "Đọc link".
Expected: bảng 6 điểm đúng như spec mục 4; bản đồ hiện 6 marker đánh số; tiêu đề tự điền "94 Tiền Cảng → 989 Quang Trung". Bấm "Tạo chuyến" → sang `/trips/<id>`. Với `ROUTING_PROVIDER=fake` thì tuyến là đường thẳng.

- [ ] **Step 4: Commit**

```bash
git add src/app/trips/new
git commit -m "feat(ui): create trip page with link parsing, stop editor and map preview"
```

---

### Task 21: Thư viện trang tài xế (lấy mẫu GPS, hàng đợi offline, gửi lô, wake lock)

**Files:**
- Create: `src/lib/driver/sampler.ts`, `src/lib/driver/queue.ts`, `src/lib/driver/sender.ts`, `src/lib/driver/wake-lock.ts`
- Test: `src/lib/driver/sampler.test.ts`, `src/lib/driver/queue.test.ts`, `src/lib/driver/sender.test.ts`

- [ ] **Step 1: Viết test thất bại**

`src/lib/driver/sampler.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { shouldRecord, type Fix } from './sampler';

const base: Fix = { lat: 10, lng: 106, recordedAtMs: 0 };
const moved = (meters: number, ms: number): Fix => ({ lat: 10, lng: 106 + meters / 109_500, recordedAtMs: ms });

describe('shouldRecord', () => {
  it('điểm đầu tiên luôn ghi', () => expect(shouldRecord(null, base)).toBe(true));
  it('< 5 giây thì bỏ dù đi xa', () => expect(shouldRecord(base, moved(200, 3000))).toBe(false));
  it('≥ 5 giây và ≥ 50 m thì ghi', () => expect(shouldRecord(base, moved(60, 6000))).toBe(true));
  it('≥ 5 giây nhưng < 50 m thì bỏ', () => expect(shouldRecord(base, moved(10, 6000))).toBe(false));
  it('≥ 30 giây thì ghi dù đứng yên', () => expect(shouldRecord(base, moved(0, 31000))).toBe(true));
  it('thời gian lùi thì bỏ', () => expect(shouldRecord({ ...base, recordedAtMs: 10000 }, moved(100, 5000))).toBe(false));
});
```

`src/lib/driver/queue.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { createPositionQueue, type KV } from './queue';

const memoryKV = (): KV => {
  const m = new Map<string, unknown>();
  return {
    get: async <T>(k: string) => m.get(k) as T | undefined,
    set: async (k: string, v: unknown) => void m.set(k, v),
  };
};
const p = (i: number) => ({ lat: 10, lng: 106 + i, speedMps: null, heading: null, accuracyM: 5, recordedAt: `2026-12-01T00:00:0${i}.000Z` });

describe('createPositionQueue', () => {
  it('push / peek / drop theo thứ tự', async () => {
    const q = createPositionQueue('t1', memoryKV());
    await Promise.all([q.push(p(1)), q.push(p(2)), q.push(p(3))]);
    expect(await q.size()).toBe(3);
    expect((await q.peek(2)).map((x) => x.lng)).toEqual([107, 108]);
    expect(await q.drop(2)).toBe(1);
    expect((await q.peek(50)).map((x) => x.lng)).toEqual([109]);
  });
  it('mỗi chuyến một hàng đợi riêng', async () => {
    const kv = memoryKV();
    await createPositionQueue('a', kv).push(p(1));
    expect(await createPositionQueue('b', kv).size()).toBe(0);
  });
  it('clear', async () => {
    const q = createPositionQueue('t1', memoryKV());
    await q.push(p(1));
    await q.clear();
    expect(await q.size()).toBe(0);
  });
});
```

`src/lib/driver/sender.test.ts`:

```ts
import { describe, expect, it, vi } from 'vitest';
import { createPositionQueue, type KV } from './queue';
import { flushOnce } from './sender';

const memoryKV = (): KV => {
  const m = new Map<string, unknown>();
  return { get: async <T>(k: string) => m.get(k) as T | undefined, set: async (k: string, v: unknown) => void m.set(k, v) };
};
const p = { lat: 10, lng: 106, speedMps: null, heading: null, accuracyM: 5, recordedAt: '2026-12-01T00:00:00.000Z' };

async function queueWith(n: number) {
  const q = createPositionQueue('t1', memoryKV());
  for (let i = 0; i < n; i++) await q.push(p);
  return q;
}

describe('flushOnce', () => {
  it('hàng đợi rỗng', async () => {
    const f = vi.fn();
    expect(await flushOnce(await queueWith(0), 't1', f as unknown as typeof fetch)).toEqual({ kind: 'empty' });
    expect(f).not.toHaveBeenCalled();
  });
  it('gửi tối đa 50 điểm, thành công thì xoá khỏi hàng đợi', async () => {
    const q = await queueWith(60);
    const f = vi.fn(async () => Response.json({ accepted: 50 }));
    const r = await flushOnce(q, 't1', f as unknown as typeof fetch);
    expect(r.kind).toBe('sent');
    expect(JSON.parse((f.mock.calls[0] as unknown as [string, RequestInit])[1].body as string).positions).toHaveLength(50);
    expect(await q.size()).toBe(10);
  });
  it('lỗi mạng hoặc 5xx thì giữ nguyên để gửi lại', async () => {
    const q = await queueWith(3);
    expect((await flushOnce(q, 't1', vi.fn(async () => { throw new Error('offline'); }) as unknown as typeof fetch)).kind).toBe('retry');
    expect((await flushOnce(q, 't1', vi.fn(async () => new Response('', { status: 503 })) as unknown as typeof fetch)).kind).toBe('retry');
    expect(await q.size()).toBe(3);
  });
  it('409 (chuyến không chạy) thì xoá hàng đợi', async () => {
    const q = await queueWith(3);
    const r = await flushOnce(q, 't1', vi.fn(async () => new Response('', { status: 409 })) as unknown as typeof fetch);
    expect(r.kind).toBe('stopped');
    expect(await q.size()).toBe(0);
  });
  it('400 (dữ liệu hỏng) thì bỏ lô đó để không kẹt', async () => {
    const q = await queueWith(3);
    const r = await flushOnce(q, 't1', vi.fn(async () => new Response('', { status: 400 })) as unknown as typeof fetch);
    expect(r.kind).toBe('dropped');
    expect(await q.size()).toBe(0);
  });
});
```

- [ ] **Step 2: Chạy test, xác nhận thất bại**

Run: `npx vitest run src/lib/driver`
Expected: FAIL — không resolve được các module.

- [ ] **Step 3: Viết `src/lib/driver/sampler.ts`**

```ts
import { haversineM } from '@/lib/geo';

export interface Fix {
  lat: number;
  lng: number;
  recordedAtMs: number;
}

export const SAMPLE = { minIntervalMs: 5_000, minMoveM: 50, heartbeatMs: 30_000 } as const;

/** Ghi khi (≥ 5 s và ≥ 50 m) hoặc ≥ 30 s kể từ điểm ghi trước. */
export function shouldRecord(last: Fix | null, cur: Fix): boolean {
  if (!last) return true;
  const dt = cur.recordedAtMs - last.recordedAtMs;
  if (dt <= 0) return false;
  if (dt >= SAMPLE.heartbeatMs) return true;
  return dt >= SAMPLE.minIntervalMs && haversineM(last, cur) >= SAMPLE.minMoveM;
}
```

- [ ] **Step 4: Viết `src/lib/driver/queue.ts`**

```ts
import type { PositionInput } from '@/lib/progress/types';

export interface KV {
  get<T>(key: string): Promise<T | undefined>;
  set(key: string, value: unknown): Promise<void>;
}

/** Hàng đợi vị trí chưa gửi, lưu trong IndexedDB (qua KV). Mọi thao tác chạy tuần tự. */
export function createPositionQueue(tripId: string, kv: KV) {
  const key = `positions:${tripId}`;
  let chain: Promise<unknown> = Promise.resolve();
  const serial = <T>(fn: () => Promise<T>): Promise<T> => {
    const run = chain.then(fn, fn);
    chain = run.catch(() => undefined);
    return run;
  };
  const read = async () => (await kv.get<PositionInput[]>(key)) ?? [];

  return {
    push: (p: PositionInput) =>
      serial(async () => {
        const q = await read();
        q.push(p);
        await kv.set(key, q);
        return q.length;
      }),
    peek: (n: number) => serial(async () => (await read()).slice(0, n)),
    drop: (n: number) =>
      serial(async () => {
        const rest = (await read()).slice(n);
        await kv.set(key, rest);
        return rest.length;
      }),
    size: () => serial(async () => (await read()).length),
    clear: () => serial(() => kv.set(key, [])),
  };
}

export type PositionQueue = ReturnType<typeof createPositionQueue>;
```

- [ ] **Step 5: Viết `src/lib/driver/sender.ts`**

```ts
import type { PositionsResponse } from '@/lib/api-types';
import type { PositionQueue } from './queue';

export const BATCH_SIZE = 50;

export type SendOutcome =
  | { kind: 'empty' }
  | { kind: 'sent'; count: number; body: PositionsResponse }
  | { kind: 'retry' }
  | { kind: 'dropped' }
  | { kind: 'stopped' };

export async function flushOnce(queue: PositionQueue, tripId: string, fetchImpl: typeof fetch = fetch): Promise<SendOutcome> {
  const batch = await queue.peek(BATCH_SIZE);
  if (batch.length === 0) return { kind: 'empty' };

  let res: Response;
  try {
    res = await fetchImpl(`/api/trips/${tripId}/positions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ positions: batch }),
    });
  } catch {
    return { kind: 'retry' };
  }

  if (res.status === 409) {
    await queue.clear();
    return { kind: 'stopped' };
  }
  if (res.status === 400) {
    await queue.drop(batch.length);
    return { kind: 'dropped' };
  }
  if (!res.ok) return { kind: 'retry' };

  await queue.drop(batch.length);
  return { kind: 'sent', count: batch.length, body: (await res.json()) as PositionsResponse };
}
```

- [ ] **Step 6: Viết `src/lib/driver/wake-lock.ts`** (API trình duyệt, kiểm thử bằng tay ở Task 25)

```ts
/** Giữ màn hình sáng. Trả về hàm huỷ. Gọi onUnsupported nếu trình duyệt không hỗ trợ hoặc bị từ chối. */
export function keepScreenOn(onUnsupported: () => void): () => void {
  if (!('wakeLock' in navigator)) {
    onUnsupported();
    return () => {};
  }
  let sentinel: WakeLockSentinel | null = null;
  let active = true;
  const acquire = async () => {
    try {
      sentinel = await navigator.wakeLock.request('screen');
    } catch {
      onUnsupported();
    }
  };
  const onVisible = () => {
    if (active && document.visibilityState === 'visible') void acquire();
  };
  void acquire();
  document.addEventListener('visibilitychange', onVisible);
  return () => {
    active = false;
    document.removeEventListener('visibilitychange', onVisible);
    void sentinel?.release();
  };
}
```

- [ ] **Step 7: Chạy test, xác nhận đạt**

Run: `npx vitest run src/lib/driver`
Expected: PASS (6 + 3 + 5 tests).

- [ ] **Step 8: Commit**

```bash
git add src/lib/driver
git commit -m "feat(driver): GPS sampling, offline queue, batch sender, wake lock"
```

---

### Task 22: Trang tài xế

**Files:**
- Create: `src/app/trips/[id]/drive/page.tsx`, `src/app/trips/[id]/drive/DriverConsole.tsx`

- [ ] **Step 1: Tạo `src/app/trips/[id]/drive/DriverConsole.tsx`**

```tsx
'use client';

import { get, set } from 'idb-keyval';
import { useEffect, useRef, useState } from 'react';
import type { PositionsResponse } from '@/lib/api-types';
import type { TripStatus } from '@/lib/db/mappers';
import { createPositionQueue } from '@/lib/driver/queue';
import { shouldRecord, type Fix } from '@/lib/driver/sampler';
import { flushOnce } from '@/lib/driver/sender';
import { keepScreenOn } from '@/lib/driver/wake-lock';
import { kmText } from '@/lib/viewer/format';

type GeoProblem = null | 'denied' | 'unavailable';
const GEO_OPTS: PositionOptions = { enableHighAccuracy: true, maximumAge: 0, timeout: 20_000 };

function GeoHelp() {
  return (
    <div className="rounded border border-red-300 p-3 text-sm">
      <p className="font-semibold text-red-700">Trình duyệt đang chặn quyền vị trí.</p>
      <p>
        <b>iPhone (Safari):</b> Cài đặt → Quyền riêng tư &amp; Bảo mật → Dịch vụ định vị → bật, rồi Cài đặt → Safari →
        Vị trí → Hỏi hoặc Cho phép. Sau đó tải lại trang.
      </p>
      <p>
        <b>Android (Chrome):</b> bấm biểu tượng bên trái thanh địa chỉ → Quyền → Vị trí → Cho phép. Sau đó tải lại
        trang.
      </p>
    </div>
  );
}

export function DriverConsole({ tripId, title, initialStatus }: { tripId: string; title: string; initialStatus: TripStatus }) {
  const [status, setStatus] = useState<TripStatus>(initialStatus);
  const [gpsSpeedKmh, setGpsSpeedKmh] = useState<number | null>(null);
  const [pending, setPending] = useState(0);
  const [lastSentAt, setLastSentAt] = useState<number | null>(null);
  const [server, setServer] = useState<PositionsResponse | null>(null);
  const [geoProblem, setGeoProblem] = useState<GeoProblem>(null);
  const [wakeLockWarning, setWakeLockWarning] = useState(false);
  const [confirmFinish, setConfirmFinish] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const queueRef = useRef(createPositionQueue(tripId, { get, set: (k, v) => set(k, v) }));
  const lastFixRef = useRef<Fix | null>(null);

  // Lấy GPS khi chuyến đang chạy
  useEffect(() => {
    if (status !== 'active') return;
    if (!('geolocation' in navigator)) {
      setGeoProblem('unavailable');
      return;
    }
    const queue = queueRef.current;
    const onPos = (pos: GeolocationPosition) => {
      setGeoProblem(null);
      const c = pos.coords;
      setGpsSpeedKmh(c.speed !== null ? c.speed * 3.6 : null);
      const fix: Fix = { lat: c.latitude, lng: c.longitude, recordedAtMs: pos.timestamp };
      if (!shouldRecord(lastFixRef.current, fix)) return;
      lastFixRef.current = fix;
      void queue
        .push({
          lat: c.latitude,
          lng: c.longitude,
          speedMps: c.speed !== null && c.speed >= 0 ? c.speed : null,
          heading: c.heading !== null && !Number.isNaN(c.heading) ? c.heading : null,
          accuracyM: c.accuracy,
          recordedAt: new Date(pos.timestamp).toISOString(),
        })
        .then(setPending);
    };
    const onErr = (e: GeolocationPositionError) =>
      setGeoProblem(e.code === e.PERMISSION_DENIED ? 'denied' : 'unavailable');

    const watchId = navigator.geolocation.watchPosition(onPos, onErr, GEO_OPTS);
    const heartbeat = setInterval(() => navigator.geolocation.getCurrentPosition(onPos, onErr, GEO_OPTS), 30_000);
    const release = keepScreenOn(() => setWakeLockWarning(true));
    return () => {
      navigator.geolocation.clearWatch(watchId);
      clearInterval(heartbeat);
      release();
    };
  }, [status]);

  // Gửi hàng đợi mỗi 3 giây
  useEffect(() => {
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    const queue = queueRef.current;
    const tick = async () => {
      if (navigator.onLine) {
        const r = await flushOnce(queue, tripId);
        if (r.kind === 'sent') {
          setServer(r.body);
          setLastSentAt(Date.now());
        }
        if (r.kind === 'stopped') setError('Chuyến không còn ở trạng thái đang chạy.');
      }
      setPending(await queue.size());
      if (!stopped) timer = setTimeout(tick, 3000);
    };
    void tick();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [tripId]);

  const start = async () => {
    setBusy(true);
    setError(null);
    const res = await fetch(`/api/trips/${tripId}/start`, { method: 'POST' });
    setBusy(false);
    if (res.ok) setStatus('active');
    else setError((await res.json().catch(() => ({}))).message ?? 'Không bắt đầu được chuyến.');
  };

  const finish = async () => {
    if (!confirmFinish) {
      setConfirmFinish(true);
      setTimeout(() => setConfirmFinish(false), 5000);
      return;
    }
    setBusy(true);
    for (let i = 0; i < 5 && (await queueRef.current.size()) > 0; i++) {
      const r = await flushOnce(queueRef.current, tripId);
      if (r.kind === 'retry') break;
    }
    const res = await fetch(`/api/trips/${tripId}/finish`, { method: 'POST' });
    setBusy(false);
    setConfirmFinish(false);
    if (res.ok) setStatus('finished');
    else setError((await res.json().catch(() => ({}))).message ?? 'Không kết thúc được chuyến.');
  };

  const speed = gpsSpeedKmh ?? server?.progress.speedKmh ?? null;
  const nextStop = server?.nextStop;

  return (
    <main className="mx-auto max-w-md space-y-4 p-4">
      <h1 className="text-lg font-semibold">{title}</h1>

      {status === 'planned' && (
        <button onClick={start} disabled={busy} className="btn-primary w-full">
          Bắt đầu chuyến
        </button>
      )}

      {status === 'active' && (
        <>
          <div className="text-center">
            <div className="text-7xl font-bold tabular-nums" data-testid="speed">
              {speed === null ? '--' : Math.round(speed)}
            </div>
            <div>km/h</div>
          </div>
          <div className="rounded border p-3">
            {server?.atFinalStop ? (
              <p className="font-semibold">Bạn đã đến nơi — Kết thúc chuyến?</p>
            ) : nextStop ? (
              <p>
                Điểm tiếp theo: <b>{nextStop.seq + 1}. {nextStop.name}</b> — còn {kmText(nextStop.remainingM)}
              </p>
            ) : (
              <p>Đang chờ vị trí đầu tiên…</p>
            )}
            {server?.progress.offRoute && <p className="text-amber-700">Đang lệch khỏi lộ trình</p>}
          </div>
          <p data-testid="send-status" className="text-sm">
            {pending === 0
              ? `Đã gửi${lastSentAt ? ` lúc ${new Date(lastSentAt).toLocaleTimeString('vi-VN')}` : ''}`
              : `Đang chờ gửi ${pending} điểm`}
          </p>
          {wakeLockWarning && <p className="text-amber-700">Giữ màn hình bật trong suốt chuyến đi.</p>}
          {geoProblem === 'denied' && <GeoHelp />}
          {geoProblem === 'unavailable' && <p className="text-red-700">Không lấy được vị trí GPS. Kiểm tra GPS của máy.</p>}
          <button onClick={finish} disabled={busy} className={`${confirmFinish ? 'btn-danger' : 'btn-secondary'} w-full`}>
            {confirmFinish ? 'Bấm lần nữa để kết thúc' : 'Kết thúc chuyến'}
          </button>
        </>
      )}

      {status === 'finished' && <p>Chuyến đã kết thúc.</p>}
      {error && <p className="text-red-700">{error}</p>}
    </main>
  );
}
```

- [ ] **Step 2: Tạo `src/app/trips/[id]/drive/page.tsx`**

```tsx
import { notFound, redirect } from 'next/navigation';
import { getOwner } from '@/lib/auth/get-owner';
import { getOwnedTrip } from '@/lib/db/trips';
import { DriverConsole } from './DriverConsole';

export const dynamic = 'force-dynamic';

export default async function DrivePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const owner = await getOwner();
  if (!owner) redirect('/login');
  const trip = await getOwnedTrip(owner.id, id);
  if (!trip) notFound();
  return <DriverConsole tripId={id} title={trip.title} initialStatus={trip.status} />;
}
```

- [ ] **Step 3: Kiểm tra bằng tay trên máy tính**

Run: `npm run dev`. Mở trang tài xế của một chuyến vừa tạo. Trong Chrome DevTools → More tools → Sensors → Location, chọn toạ độ điểm 1 (10.384023, 107.107271).
Expected: bấm "Bắt đầu chuyến" → trình duyệt hỏi quyền vị trí → sau vài giây hiện "Đã gửi lúc …" và "Điểm tiếp theo: 2. Trạm Dừng Nghỉ FUTA… — còn … km". Đổi toạ độ sang điểm 2 hai lần cách nhau > 5 giây → "Điểm tiếp theo" chuyển sang điểm 3. Bật Offline trong tab Network → "Đang chờ gửi N điểm" tăng; tắt Offline → về "Đã gửi".

- [ ] **Step 4: Commit**

```bash
git add src/app/trips/[id]/drive
git commit -m "feat(ui): driver page with GPS tracking, offline queue and trip controls"
```

---

### Task 23: Trang người thân

**Files:**
- Create: `src/app/t/[token]/page.tsx`, `src/app/t/[token]/ViewerClient.tsx`, `src/app/t/[token]/FinishedSummary.tsx`

- [ ] **Step 1: Tạo `src/app/t/[token]/FinishedSummary.tsx`**

```tsx
import { durationText, hhmm, kmText } from '@/lib/viewer/format';
import type { ViewerSnapshot } from '@/lib/viewer/snapshot';
import { stopStatusText } from '@/lib/viewer/timeline';

export function FinishedSummary({ snap }: { snap: ViewerSnapshot }) {
  const totalS =
    snap.startedAt && snap.finishedAt ? (Date.parse(snap.finishedAt) - Date.parse(snap.startedAt)) / 1000 : null;
  return (
    <section className="space-y-3">
      <h2 className="text-lg font-semibold">Tóm tắt chuyến đi</h2>
      <dl className="grid grid-cols-2 gap-2 text-sm">
        <dt className="label">Xuất phát</dt>
        <dd>{snap.startedAt ? hhmm(snap.startedAt) : '—'}</dd>
        <dt className="label">Kết thúc</dt>
        <dd>{snap.finishedAt ? hhmm(snap.finishedAt) : '—'}</dd>
        <dt className="label">Tổng quãng đường</dt>
        <dd>{kmText(snap.progress?.distanceDoneM ?? 0)}</dd>
        <dt className="label">Tổng thời gian</dt>
        <dd>{totalS === null ? '—' : durationText(totalS)}</dd>
      </dl>
      <ol className="space-y-1">
        {snap.stops.map((s) => (
          <li key={s.seq} data-testid={`timeline-${s.seq}`} className="flex justify-between gap-2 border-b pb-1">
            <span>
              {s.seq + 1}. {s.name}
            </span>
            <span className="shrink-0 text-sm text-slate-600">{stopStatusText(s, snap)}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}
```

- [ ] **Step 2: Tạo `src/app/t/[token]/ViewerClient.tsx`**

```tsx
'use client';

import { useEffect, useMemo, useState } from 'react';
import { TripMapLazy } from '@/components/TripMapLazy';
import { channelName, SNAPSHOT_EVENT } from '@/lib/realtime/channel';
import { createSupabaseBrowserClient } from '@/lib/supabase/browser';
import type { LngLat } from '@/lib/types';
import { hhmm, kmText, signalText } from '@/lib/viewer/format';
import type { ViewerSnapshot } from '@/lib/viewer/snapshot';
import { stopStatusText } from '@/lib/viewer/timeline';
import { FinishedSummary } from './FinishedSummary';

const POLL_MS = 15_000;

export function ViewerClient({ token, geometry, initial }: { token: string; geometry: LngLat[] | null; initial: ViewerSnapshot }) {
  const [snap, setSnap] = useState(initial);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  // Realtime, chuyển sang polling 15 s khi kênh lỗi
  useEffect(() => {
    const supabase = createSupabaseBrowserClient();
    let disposed = false;
    let poll: ReturnType<typeof setInterval> | null = null;
    const refresh = async () => {
      const r = await fetch(`/api/t/${token}`, { cache: 'no-store' }).catch(() => null);
      if (r?.ok && !disposed) setSnap((await r.json()) as ViewerSnapshot);
    };
    const startPolling = () => {
      if (poll || disposed) return;
      void refresh();
      poll = setInterval(refresh, POLL_MS);
    };
    const stopPolling = () => {
      if (poll) clearInterval(poll);
      poll = null;
    };
    const channel = supabase
      .channel(channelName(token))
      .on('broadcast', { event: SNAPSHOT_EVENT }, ({ payload }) => setSnap(payload as ViewerSnapshot))
      .subscribe((status) => {
        if (disposed) return;
        if (status === 'SUBSCRIBED') {
          stopPolling();
          void refresh();
        } else {
          startPolling();
        }
      });
    return () => {
      disposed = true;
      stopPolling();
      void supabase.removeChannel(channel);
    };
  }, [token]);

  const mapStops = useMemo(
    () => initial.stops.map((s) => ({ seq: s.seq, name: s.name, lat: s.lat, lng: s.lng })),
    [initial.stops],
  );
  const p = snap.progress;
  const car = useMemo(
    () => (p && p.lat !== null && p.lng !== null ? { lat: p.lat, lng: p.lng, heading: p.heading } : null),
    [p?.lat, p?.lng, p?.heading], // eslint-disable-line react-hooks/exhaustive-deps
  );

  if (snap.status === 'finished') {
    return (
      <main className="mx-auto max-w-2xl space-y-4 p-4">
        <h1 className="text-xl font-semibold">{snap.title}</h1>
        <FinishedSummary snap={snap} />
      </main>
    );
  }

  const signal = signalText(p?.lastFixAt ?? null, now);
  const nextStop = p && p.nextStopSeq !== null ? snap.stops[p.nextStopSeq] : null;

  return (
    <main className="mx-auto max-w-2xl space-y-4 p-4">
      <header>
        <h1 className="text-xl font-semibold">{snap.title}</h1>
        <p data-testid="signal" className={signal.lost ? 'font-semibold text-red-700' : 'text-sm text-slate-500'}>
          {snap.status === 'planned' ? 'Chưa khởi hành' : signal.text}
        </p>
        {p?.offRoute && <p className="text-amber-700">Xe đang đi khác lộ trình dự kiến</p>}
      </header>

      {snap.status === 'active' && p && (
        <dl className="grid grid-cols-2 gap-3 text-sm">
          <div>
            <dt className="label">Đã đi</dt>
            <dd className="text-lg font-semibold">
              {kmText(p.distanceDoneM)} / {kmText(snap.totalDistanceM)}
            </dd>
          </div>
          <div>
            <dt className="label">Tốc độ</dt>
            <dd className="text-lg font-semibold">{p.speedKmh === null ? '--' : Math.round(p.speedKmh)} km/h</dd>
          </div>
          <div>
            <dt className="label">Điểm tiếp theo</dt>
            <dd>
              {nextStop ? `${nextStop.seq + 1}. ${nextStop.name}` : '—'}
              {p.etaNextAt && <b> · {hhmm(p.etaNextAt)}</b>}
            </dd>
          </div>
          <div>
            <dt className="label">Dự kiến đến đích</dt>
            <dd className="text-lg font-semibold">{p.etaFinalAt ? hhmm(p.etaFinalAt) : '—'}</dd>
          </div>
        </dl>
      )}

      <TripMapLazy geometry={geometry} stops={mapStops} car={car} className="h-[55vh] w-full rounded" />

      <ol className="space-y-2">
        {snap.stops.map((s) => (
          <li key={s.seq} data-testid={`timeline-${s.seq}`} className="flex justify-between gap-2 border-b pb-1">
            <span>
              {s.seq + 1}. {s.name}
            </span>
            <span className="shrink-0 text-sm text-slate-600">{stopStatusText(s, snap)}</span>
          </li>
        ))}
      </ol>
    </main>
  );
}
```

- [ ] **Step 3: Tạo `src/app/t/[token]/page.tsx`**

```tsx
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getProgress, getStops, getTripByToken } from '@/lib/db/trips';
import { buildViewerSnapshot } from '@/lib/viewer/snapshot';
import { ViewerClient } from './ViewerClient';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Theo dõi chuyến đi', robots: { index: false, follow: false } };

export default async function ViewerPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const trip = await getTripByToken(token);
  if (!trip) notFound();
  const [stops, progress] = await Promise.all([getStops(trip.id), getProgress(trip.id)]);
  return (
    <ViewerClient
      token={token}
      geometry={trip.status === 'finished' ? null : trip.route.geometry}
      initial={buildViewerSnapshot(trip, stops, progress)}
    />
  );
}
```

- [ ] **Step 4: Kiểm tra bằng tay**

Mở link chia sẻ ở một cửa sổ ẩn danh (không đăng nhập), song song với trang tài xế đang giả lập vị trí như Task 22.
Expected:
- Trước khi bắt đầu: "Chưa khởi hành" ở dòng tín hiệu và mọi dòng timeline.
- Sau khi bắt đầu và đổi vị trí: marker xe di chuyển, "Cập nhật X giây trước" đếm lên, timeline điểm 1 "Đã qua lúc HH:mm", ETA hiện giờ.
- Token sai (sửa một ký tự) → trang 404.
- View source có `<meta name="robots" content="noindex, nofollow">`.
- Kết thúc chuyến → trang tự chuyển sang "Tóm tắt chuyến đi", không còn bản đồ.

- [ ] **Step 5: Commit**

```bash
git add src/app/t
git commit -m "feat(ui): public viewer page with realtime updates and polling fallback"
```

---

### Task 24: Kiểm thử E2E (Playwright)

**Files:**
- Create: `playwright.config.ts`, `e2e/trip-flow.spec.ts`
- Modify: `.gitignore`

Điều kiện: Supabase local đang chạy (Task 11), `.env.local` có `OWNER_EMAILS` chứa `E2E_OWNER_EMAIL`. Không có dev server nào đang chạy ở cổng 3000, để Playwright tự khởi động với `ROUTING_PROVIDER=fake` (Mapbox được giả lập).

- [ ] **Step 1: Tạo `playwright.config.ts`**

```ts
import { loadEnvConfig } from '@next/env';
import { defineConfig, devices } from '@playwright/test';

loadEnvConfig(process.cwd());

export default defineConfig({
  testDir: 'e2e',
  timeout: 120_000,
  use: { ...devices['Desktop Chrome'], baseURL: 'http://localhost:3000' },
  webServer: {
    command: 'npm run dev',
    url: 'http://localhost:3000/login',
    reuseExistingServer: false,
    timeout: 120_000,
    env: { ROUTING_PROVIDER: 'fake', NEXT_PUBLIC_APP_URL: 'http://localhost:3000' },
  },
});
```

- [ ] **Step 2: Thêm vào `.gitignore`**

```
/test-results/
/playwright-report/
```

- [ ] **Step 3: Viết `e2e/trip-flow.spec.ts`**

```ts
import { expect, test, type Page } from '@playwright/test';
import { createClient } from '@supabase/supabase-js';
import { EXPECTED_STOPS, FIXTURE_EXPANDED_URL } from '../src/lib/gmaps-link/__fixtures__/links';

const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
  auth: { persistSession: false },
});
const OWNER = process.env.E2E_OWNER_EMAIL!;

async function login(page: Page) {
  await admin.auth.admin.createUser({ email: OWNER, email_confirm: true }); // bỏ qua lỗi "đã tồn tại"
  const { data, error } = await admin.auth.admin.generateLink({ type: 'magiclink', email: OWNER });
  if (error) throw error;
  await page.goto(`/auth/confirm?token_hash=${data.properties.hashed_token}&type=magiclink`);
  await expect(page).toHaveURL('http://localhost:3000/');
}

test('tạo chuyến từ link, chạy, người thân theo dõi, kết thúc', async ({ browser }) => {
  const [s0, s1] = EXPECTED_STOPS;
  const driverCtx = await browser.newContext({
    permissions: ['geolocation'],
    geolocation: { latitude: s0.lat, longitude: s0.lng },
  });
  const page = await driverCtx.newPage();
  await login(page);

  // Tạo chuyến từ link fixture (link đầy đủ → không gọi mạng)
  await page.goto('/trips/new');
  await page.getByLabel('Link Google Maps').fill(FIXTURE_EXPANDED_URL);
  await page.getByRole('button', { name: 'Đọc link' }).click();
  await expect(page.getByTestId('stop-row')).toHaveCount(6);
  await expect(page.getByLabel('Tên điểm 1')).toHaveValue(s0.name);
  await page.getByRole('button', { name: 'Tạo chuyến' }).click();
  await expect(page).toHaveURL(/\/trips\/[0-9a-f-]{36}$/);
  const shareUrl = await page.getByTestId('share-url').inputValue();

  // Người thân mở link, chưa khởi hành
  const viewerCtx = await browser.newContext();
  const viewer = await viewerCtx.newPage();
  await viewer.goto(shareUrl);
  await expect(viewer.getByTestId('signal')).toHaveText('Chưa khởi hành');

  // Tài xế bắt đầu và chạy tới điểm 2
  await page.getByRole('link', { name: 'Mở trang tài xế' }).click();
  await page.getByRole('button', { name: 'Bắt đầu chuyến' }).click();
  await expect(page.getByTestId('send-status')).toContainText('Đã gửi', { timeout: 20_000 });

  await page.waitForTimeout(6000);
  await driverCtx.setGeolocation({ latitude: (s0.lat + s1.lat) / 2, longitude: (s0.lng + s1.lng) / 2 });
  await page.waitForTimeout(6000);
  await driverCtx.setGeolocation({ latitude: s1.lat, longitude: s1.lng });

  await expect(viewer.getByTestId('timeline-0')).toContainText('Đã qua lúc', { timeout: 30_000 });
  await expect(viewer.getByTestId('timeline-1')).toContainText('Đang nghỉ từ', { timeout: 30_000 });
  await expect(viewer.getByTestId('timeline-2')).toContainText('Dự kiến');
  await expect(viewer.getByTestId('signal')).toContainText('Cập nhật');

  // Kết thúc (xác nhận 2 bước)
  await page.getByRole('button', { name: 'Kết thúc chuyến' }).click();
  await page.getByRole('button', { name: 'Bấm lần nữa để kết thúc' }).click();
  await expect(page.getByText('Chuyến đã kết thúc.')).toBeVisible();

  await expect(viewer.getByText('Tóm tắt chuyến đi')).toBeVisible({ timeout: 30_000 });
  await expect(viewer.getByTestId('trip-map')).toHaveCount(0);
});

test('token sai → 404', async ({ page }) => {
  const res = await page.goto('/t/AAAAAAAAAAAAAAAAAAAAAA');
  expect(res?.status()).toBe(404);
});
```

- [ ] **Step 4: Chạy E2E**

Run: `npm run e2e`
Expected: `2 passed`.

Nếu bước "Đang nghỉ từ" quá thời gian, kiểm tra theo thứ tự: (1) log server có `broadcast thất bại` không; (2) Realtime trong Studio có cho kênh công khai không; (3) gọi trực tiếp `GET /api/t/<token>` xem `stops[1].arrivedAt` đã có chưa.

- [ ] **Step 5: Commit**

```bash
git add playwright.config.ts e2e .gitignore
git commit -m "test(e2e): full trip flow with mocked routing and emulated geolocation"
```

---

### Task 25: Kiểm tra Mapbox thật, deploy và thử trên điện thoại

**Files:**
- Create: `scripts/smoke-mapbox.ts`, `vercel.json`

- [ ] **Step 1: Tạo `scripts/smoke-mapbox.ts`**

```ts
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
```

- [ ] **Step 2: Chạy với Mapbox thật**

Tạo tài khoản Mapbox, lấy access token, đặt `MAPBOX_ACCESS_TOKEN` trong `.env.local`.
Run: `npm run smoke:mapbox`
Expected: in ra `coords = segments + 1`, `legEndIndex` có 5 phần tử tăng dần, `km` khoảng 800–900, `hours` khoảng 13–16.
Nếu báo `Số toạ độ … không khớp số đoạn annotation` thì giả định ghép leg trong `buildRouteResult` sai với dữ liệu thật: dừng lại, lưu response vào fixture mới và sửa `buildRouteResult` (thêm test) trước khi deploy.

- [ ] **Step 3: Tạo `vercel.json`** (đặt hàm serverless gần Supabase Singapore)

```json
{ "regions": ["sin1"] }
```

- [ ] **Step 4: Commit**

```bash
git add scripts/smoke-mapbox.ts vercel.json
git commit -m "chore: add Mapbox smoke script and Vercel region config"
```

- [ ] **Step 5: Tạo Supabase cloud** (thao tác trên dashboard, cần chủ dự án làm)

1. Tạo project, region **Southeast Asia (Singapore)**.
2. `npx supabase link --project-ref <ref>` rồi `npx supabase db push` → áp migration.
3. Authentication → Sign In / Providers → Email: **tắt** "Allow new users to sign up".
4. Authentication → URL Configuration: Site URL = `https://<domain>`, Redirect URLs thêm `https://<domain>/auth/confirm`.
5. Authentication → Emails → Magic Link: dán nội dung `supabase/templates/magic_link.html`.
6. Realtime → Settings: đảm bảo cho phép kênh công khai ("Allow public access" bật).
7. Tạo user chủ chuyến bằng biến môi trường production:
   `NEXT_PUBLIC_SUPABASE_URL=<url> SUPABASE_SERVICE_ROLE_KEY=<key> npx tsx scripts/create-owner.ts <email>`

SMTP mặc định của Supabase chỉ gửi được vài email mỗi giờ. Một người dùng thì đủ; nếu thiếu thì cấu hình SMTP riêng.

- [ ] **Step 6: Deploy Vercel** (cần chủ dự án đẩy repo lên GitHub và liên kết Vercel)

Đặt Environment Variables: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `MAPBOX_ACCESS_TOKEN`, `OWNER_EMAILS`, `NEXT_PUBLIC_APP_URL=https://<domain>`. **Không** đặt `ROUTING_PROVIDER`.
Expected: build xanh, `https://<domain>/` chuyển về `/login`.

- [ ] **Step 7: Thử thật trên điện thoại**

Checklist, ghi kết quả vào `docs/superpowers/specs/2026-11-25-route-tracker-design.md` mục mới "Kết quả thử nghiệm GĐ1":

- [ ] Đăng nhập bằng magic link mở trên điện thoại (link mở trong trình duyệt khác với nơi yêu cầu vẫn vào được).
- [ ] Tạo chuyến từ `https://maps.app.goo.gl/VwHYsgi3VkJEBJX4A` → 6 điểm, tuyến Mapbox hiển thị đúng.
- [ ] **Android Chrome:** bắt đầu chuyến, cấp quyền vị trí, màn hình không tắt trong 10 phút.
- [ ] **iOS Safari:** như trên; nếu không có Wake Lock thì cảnh báo "Giữ màn hình bật…" hiện ra.
- [ ] Người xem trên máy khác thấy xe di chuyển, trễ dưới ~10 giây.
- [ ] Bật chế độ máy bay 1 phút → "Đang chờ gửi N điểm" tăng; tắt → gửi bù, người xem thấy vị trí mới.
- [ ] Từ chối quyền vị trí → hiện hướng dẫn bật lại.
- [ ] Dừng xe > 3 phút với màn hình tắt → người xem thấy "Mất tín hiệu từ HH:mm".
- [ ] Đến một trạm dừng → timeline "Đang nghỉ từ HH:mm"; rời đi → "Đã qua lúc HH:mm".
- [ ] Kết thúc → người xem chỉ còn tóm tắt; bảng `positions` của chuyến trống.
- [ ] "Tạo lại link chia sẻ" → link cũ trả 404.

---

## Đối chiếu spec

| Mục spec | Task |
|---|---|
| 1. Mục tiêu (1 chủ chuyến, người xem không đăng nhập, nhiều chuyến) | 12, 19, 23 |
| 2. Công nghệ, `driving` + annotations | 1, 6 |
| 3. Kiến trúc: ghi qua API + service role, không lộ secret, kênh `trip:<token>` | 12, 15, 17 |
| 4. Đọc link (rút gọn, chống SSRF, query, path, lỗi, nhập tay, fixture 6 điểm) | 3, 4, 5, 20 |
| 5.1 Luồng tạo chuyến, dwell mặc định 0/15/0 | 15, 20 |
| 5.2 `RoutingProvider`, quy đổi maxspeed | 6 |
| 6. Bảng, RLS, xoá positions khi kết thúc | 11, 13, 16 |
| 7.1 Bảng điều khiển, `OWNER_EMAILS`, copy/tạo lại link | 12, 19 |
| 7.2 Trang tạo chuyến | 20 |
| 7.3 Trang tài xế: start/finish 2 bước, watchPosition, ngưỡng gửi, lô ≤ 50, IndexedDB, Wake Lock, hiển thị | 21, 22 |
| 7.4 Trang người thân: 404, bản đồ, timeline, ETA, "Cập nhật X giây", mất tín hiệu 3 phút, planned/finished, Realtime + polling 15 s, noindex | 14, 23 |
| 8. API + Zod + 409 | 10, 15, 16, 17 |
| 9. Xử lý lô vị trí (lọc, tốc độ, chiếu, lệch tuyến, đến/rời, ETA, broadcast) | 7, 8, 9, 17 |
| 10. Xử lý lỗi | 5, 15, 17, 21, 22, 23 |
| 11. Kiểm thử unit + E2E | 2–10, 13, 14, 21, 24 |
| 12. Cấu hình | 1, 25 |
