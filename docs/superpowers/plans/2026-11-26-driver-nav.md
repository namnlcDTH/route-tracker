# Trang lái dẫn đường (turn-by-turn) — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans. Steps dùng checkbox (`- [ ]`).

**Goal:** Trang lái khi chuyến `active` thành màn hình dẫn đường: bản đồ 3D nghiêng bám xe, thẻ rẽ, biển tốc độ, thanh ETA, tên đường, giọng nói tiếng Việt.

**Architecture:** Mapbox `steps` (đã có trong request) được tách thành `maneuvers` lưu trong `trips.route` (jsonb). Logic thuần ở `src/lib/nav/` (chỉ dẫn, guidance, announcer) chạy ở client trên vị trí GPS đã khớp tuyến bằng `createLimitTracker` sẵn có. `useSpeedAlerts` mở rộng thành nguồn duy nhất cho GPS-khớp-tuyến + giọng nói + tắt tiếng, trả thêm `guidance`; `DriverConsole` dùng hook này trực tiếp và vẽ lớp phủ `NavHud`. `TripMap` thêm camera `nav` (pitch/bearing/zoom theo tốc độ) và lớp nhà 3D.

**Tech Stack:** Next.js 15, React 19, MapLibre GL 6, Vitest, Playwright.

Spec: `docs/superpowers/specs/2026-11-26-driver-nav-design.md`.

---

## File map

| File | Trách nhiệm |
| --- | --- |
| `src/lib/routing/types.ts` (sửa) | Kiểu `Maneuver`, `RouteResult.maneuvers?` |
| `src/lib/routing/maneuvers.ts` (mới) + test | Tách `Maneuver[]` từ legs/steps Mapbox |
| `src/lib/routing/mapbox.ts` (sửa) | Gọi `buildManeuvers` trong `buildRouteResult` |
| `src/lib/routing/fake.ts` (sửa) + test | Sinh maneuver giả mỗi chặng |
| `src/lib/nav/instructions.ts` + test | Câu tiếng Việt, khoảng cách, icon |
| `src/lib/nav/guidance.ts` + test | Bước kế tiếp, khoảng cách, tên đường hiện tại |
| `src/lib/nav/announcer.ts` + test | Khi nào đọc gì |
| `src/lib/speed/lookup.ts` (sửa) | `LimitReading` thêm `t` (vị trí trong đoạn) |
| `src/lib/speed/zones.ts` (sửa) | `SpeedRoute.maneuvers?`, `stopNames?`; `toSpeedRoute`/`compactSpeedRoute` giữ chúng |
| `src/lib/speed/voice.ts` (sửa) | `speak(text, { priority })` — ưu tiên chỉ đường |
| `src/app/trips/[id]/drive/useSpeedAlerts.ts` (sửa) | Thêm guidance + announcer, trả `guidance`, `bearing` |
| `src/components/NavHud.tsx` (mới) | Thẻ rẽ, biển tốc độ, thanh dưới, tên đường, thanh nút trái |
| `src/components/NavArrow.tsx` (mới) | SVG mũi tên theo icon |
| `src/components/TripMap.tsx` (sửa) | camera `nav`, lớp `fill-extrusion` |
| `src/app/trips/[id]/drive/DriverConsole.tsx` (sửa) | Dùng hook trực tiếp, bố cục dẫn đường khi active |
| `src/app/trips/[id]/drive/SimConsole.tsx` (sửa) | Dùng NavHud + bản đồ với vị trí giả |
| `src/app/trips/[id]/drive/page.tsx` (sửa) | Truyền tên điểm dừng vào SpeedRoute |
| `src/app/globals.css` (sửa) | Style `nav-*` |

## Task 1: Kiểu + tách maneuver từ Mapbox

- [ ] Thêm vào `types.ts`:
  ```ts
  export type ManeuverType = 'depart'|'turn'|'continue'|'merge'|'on_ramp'|'off_ramp'|'fork'|'end_of_road'|'roundabout'|'exit_roundabout'|'new_name'|'notification'|'uturn'|'arrive_stop'|'arrive_final';
  export type ManeuverModifier = 'uturn'|'sharp right'|'right'|'slight right'|'straight'|'slight left'|'left'|'sharp left';
  export interface Lane { indications: string[]; valid: boolean }
  export interface Maneuver { at: number; type: ManeuverType; modifier?: ManeuverModifier; exit?: number; name: string; stopSeq?: number; lanes?: Lane[] }
  ```
  và `maneuvers?: Maneuver[]` trong `RouteResult`.
- [ ] Test `maneuvers.test.ts` (viết trước, chạy thấy FAIL):
  1. 2 chặng, mỗi bước có geometry; ra `depart@0`, `turn right@k` tên "Lê Lợi", `arrive_stop@legEnd0 stopSeq 1`, (depart chặng 2 bị bỏ), `arrive_final@last stopSeq 2`.
  2. `ref` dùng khi `name` rỗng.
  3. `rotary` → `roundabout`; `turn`+`uturn` → `uturn`; type lạ → `turn`.
  4. Lanes lấy từ giao lộ cuối có `lanes` của bước trước.
  5. Tổng đoạn không khớp `segCount` → `undefined`.
- [ ] Viết `buildManeuvers(legs, segCount)`; gọi trong `buildRouteResult` khi `hasSteps`; spread `...(maneuvers ? { maneuvers } : {})`.
- [ ] `npx vitest run src/lib/routing` PASS; commit `feat(routing): extract turn-by-turn maneuvers from Mapbox steps`.

## Task 2: Fake provider có maneuver

- [ ] Test trong `fake.test.ts`: có `depart@0`, mỗi chặng một `turn right` ở giữa chặng tên `Đường giả N`, `arrive_stop`/`arrive_final` ở `legEndIndex`.
- [ ] Sửa `fake.ts`; test PASS; commit.

## Task 3: `nav/instructions.ts`

- [ ] Test: `distanceText(30)='30 m'`, `(849)='850 m'`, `(1520)='1,5 km'`, `(12400)='12 km'`; `maneuverText` cho turn right + tên → "Rẽ phải vào Lê Lợi"; slight left không tên → "Chếch trái"; uturn → "Quay đầu"; roundabout exit 2 → "Vào vòng xuyến, lối ra thứ 2"; merge → "Nhập vào QL1A"; continue straight → "Đi thẳng vào …"; arrive_stop với tên → "Đến điểm dừng 3: Kho A"; arrive_final → "Đến nơi"; `spokenText(m, 500)` = "500 mét nữa, rẽ phải vào Lê Lợi", `spokenText(m, 1500)` = "1,5 ki lô mét nữa, …", `spokenText(m, null)` = "Rẽ phải vào Lê Lợi"; `maneuverIcon` map đúng.
- [ ] Viết, PASS, commit.

## Task 4: `nav/guidance.ts`

- [ ] `createGuide(geometry, maneuvers)` → `{ at(seg, t): Guidance | null }` với `Guidance = { next: Maneuver; distanceM: number; after: Maneuver | null; currentName: string }`; `routeBearing(geometry, seg)`.
- [ ] Test: tuyến thẳng 10 đoạn 100 m; maneuver ở 0, 4, 10. Tại seg 1 t .5 → next@4, distance 250, after@10 (cách 600 < 1000), currentName = name của @0. Tại seg 5 → next@10 distance tương ứng, after null. Sau cuối → null. Danh sách rỗng → null.
- [ ] Viết, PASS, commit.

## Task 5: `nav/announcer.ts`

- [ ] `createAnnouncer()` → `{ update({ next, distanceM, speedKmh, offRoute }): 'far'|'near'|'now'|null }` (trả mốc cần đọc, caller tự ghép câu).
- [ ] Test: phố (30 km/h): 600 m → null; 480 → far; 470 → null; 140 → near; 25 → now; lần 2 → null. Cao tốc (90): 1900 → far. Bắt đầu ở 100 m → near (bỏ far). Nhảy lùi 130→160→140 không đọc lại near. Maneuver mới → reset. offRoute → null. `depart` không đọc.
- [ ] Viết, PASS, commit.

## Task 6: Hook + voice + speed route

- [ ] `lookup.ts`: thêm `t` vào `LimitReading` (OFF: `t: null`). Cập nhật test nếu so sánh object.
- [ ] `zones.ts`: `SpeedRoute` thêm `maneuvers?`, `stopNames?: string[]`; `toSpeedRoute(route, stopNames?)`; `compactSpeedRoute` giữ nguyên hai trường.
- [ ] `voice.ts`: `speak(text, opts?: { priority?: boolean })` — priority → `synth.cancel()` trước khi đọc; không priority mà đang `synth.speaking` → bỏ qua câu cảnh báo tốc độ? Không: xếp hàng bình thường. Test hiện có vẫn PASS.
- [ ] `useSpeedAlerts`: tạo `guide` + `announcer` khi `route.maneuvers` có; trong `push` tính guidance từ `reading.segIndex/t`, gọi announcer, đọc `spokenText` (priority) khi không tắt tiếng; state thêm `guidance: Guidance | null`, `bearing: number | null` (routeBearing của đoạn khớp), `segIndex`.
- [ ] `page.tsx` truyền `stopRows.map(s=>s.name)`.
- [ ] `npx tsc --noEmit`, vitest PASS, commit.

## Task 7: TripMap camera `nav` + nhà 3D

- [ ] `MapCamera.mode` thêm `'nav'`; prop `navBearing?: number | null`, `navSpeedKmh?: number | null`, `buildings3d?: boolean`.
- [ ] Effect `nav`: `easeTo({ center, bearing, pitch: 55, zoom: zoomForSpeed(v), padding: {...padding, top: padding.top + h*0.35}, duration: 900 })`. `zoomForSpeed`: ≤30→17, ≤60→16, ≤90→15, else 14.5.
- [ ] Rời `nav`/`follow` sang `overview` đặt lại `pitch 0, bearing 0`.
- [ ] `buildings3d`: sau load, nếu `map.getSource('openmaptiles')` có → `addLayer({ id:'bld-3d', type:'fill-extrusion', source:'openmaptiles', 'source-layer':'building', minzoom:14, paint:{ 'fill-extrusion-color':'#2a3140', 'fill-extrusion-height':['coalesce',['get','render_height'],8], 'fill-extrusion-base':['coalesce',['get','render_min_height'],0], 'fill-extrusion-opacity':0.6 } })`.
- [ ] Marker xe: `rotationAlignment: 'map'` giữ; ở nav xe xoay đúng hướng nên mũi tên chỉ lên.
- [ ] tsc PASS, commit.

## Task 8: NavHud + DriverConsole + CSS

- [ ] `NavArrow` SVG theo icon.
- [ ] `NavHud` props: `guidance`, `fallbackNext` (điểm dừng kế + km), `offRoute`, `speedKmh`, `limit`, `overspeed`, `etaAt`, `remainingS`, `remainingM`, `currentName`, `muted`, `audioReady`, `onToggleMute`, `onEnableAudio`, `cameraMode`, `onFollow`, `onOverview`, `sheetOpen`, `onToggleSheet`. Giữ `data-testid="speed"` và `"speed-limit"`.
- [ ] `DriverConsole`: khi `active && !otherTab` gọi `useSpeedAlerts(speedRoute)` + `useGpsSpeedFixes(tabLock==='held', push)` trực tiếp (bỏ `<SpeedAlerts>` ở bảng); camera mặc định `nav` khi active; ẩn `drv-head`/`drv-camera` cũ khi active; bảng chi tiết (`drv-sheet`) thành ngăn kéo mở bằng nút ^; `remainingS` = `etaFinalAt − now`.
- [ ] CSS `nav-*`: thẻ xanh `#2f6fed`, biển tròn viền đỏ, thanh dưới tối, rail trái, viên tên đường; dọc/ngang qua `@media (orientation: landscape) and (min-width: 700px)`.
- [ ] tsc, lint, vitest PASS; commit.

## Task 9: SimConsole

- [ ] Thêm bản đồ (TripMapLazy camera `nav`, car = điểm mô phỏng + bearing tuyến) + `NavHud` phía trên các điều khiển mô phỏng (thu gọn thành ngăn dưới).
- [ ] tsc/lint PASS; commit.

## Task 10: E2E + build + PR

- [ ] Chạy `npx playwright test` (cần Supabase local — nếu không chạy được thì ghi rõ trong PR). Sửa selector nếu thay đổi bố cục làm hỏng test.
- [ ] `npm run build` PASS.
- [ ] Push `feat/driver-nav`, tạo PR vào `master` (nhánh production của Vercel; repo không có `main`).
