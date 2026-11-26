# Route Tracker GĐ2 — Cảnh báo tốc độ cho tài xế

- Ngày: 2026-11-26
- Phụ thuộc: GĐ1 (`docs/superpowers/specs/2026-11-25-route-tracker-design.md`), đặc biệt `RouteResult.segMaxspeedKmh`.
- Nhánh: `feat/speed-alerts` (worktree `C:\Routing\Routing-speed-alerts`), tách từ `feat/route-tracker-phase1`.

## 1. Mục tiêu

Trang tài xế hiển thị tốc độ hiện tại cạnh biển giới hạn tốc độ của đoạn đường đang chạy, và cảnh báo bằng giọng nói tiếng Việt khi vượt tốc độ. Có chế độ mô phỏng để thử mà không cần lái xe.

Ngoài phạm vi: cảnh báo cho người thân, lưu lịch sử vượt tốc độ, phân biệt trong/ngoài khu dân cư, camera phạt nguội.

## 2. Nguồn giới hạn tốc độ

1. `segMaxspeedKmh[i]` (OSM qua Mapbox) nếu khác null → `estimated = false`.
2. Nếu null → mặc định theo loại đường của đoạn (`segRoadClass[i]`), Thông tư 38/2024/TT-BGTVT, xe con, ngoài khu dân cư, chọn mức thận trọng:

| `RoadClass` | Mặc định (km/h) |
|---|---|
| `motorway` | 90 |
| `trunk` | 80 |
| `primary` | 80 |
| `secondary`, `other`, `null` | không có (không hiện biển) |

→ `estimated = true`.

### 2.1 Loại đường từ Mapbox
- Gọi Directions thêm `steps=true`.
- Mỗi leg có `steps[]`; mỗi step có `geometry.coordinates` (GeoJSON), `maneuver.type`, `intersections[0].mapbox_streets_v8.class`.
- Quy đổi class Mapbox → `RoadClass`: `motorway`→`motorway`; `trunk`→`trunk`; `primary`→`primary`; `secondary`→`secondary`; còn lại (kể cả `motorway_link`, `trunk_link`, `street`…) → `other`; thiếu → `null`.
- Mỗi step (bỏ step có `maneuver.type === 'arrive'`) chiếm `coordinates.length − 1` đoạn liên tiếp của leg, gán class của step.
- Nếu tổng số đoạn từ các step khác số đoạn annotation của leg → toàn bộ đoạn của leg đó là `null` (không đoán).
- `RouteResult.segRoadClass?: (RoadClass | null)[]` — tùy chọn; chuyến tạo trước GĐ2 không có trường này và được xử lý như toàn `null`.

### 2.2 Vùng tốc độ
`buildSpeedZones(route)` gộp các đoạn liên tiếp có cùng `(kmh, estimated)` thành `SpeedZone { fromSeg, toSeg, kmh, estimated }` (bao gồm hai đầu). Đoạn không có giới hạn không thuộc vùng nào.

Trang server `/trips/[id]/drive` tính `SpeedRoute { geometry, zones }` từ `trip.route` và truyền cho client một lần.

## 3. Trên điện thoại

| Module | Hành vi |
|---|---|
| `lookup.ts` – `createLimitTracker(speedRoute)` | `update(p)` tìm đoạn gần nhất: lần đầu hoặc khi kết quả cửa sổ > 60 m thì quét toàn tuyến; còn lại quét cửa sổ `[last−20, last+400]`. Khoảng cách tới tuyến > 60 m → `{ offRoute: true, limit: null }`. Ngược lại trả `limit` của vùng chứa đoạn (tìm nhị phân) hoặc `null`. |
| `speed-source.ts` – `createSpeedEstimator()` | `push(fix)` → km/h hoặc null. Dùng `speedMps` nếu có; nếu null và có fix trước cách 1–30 s thì tính từ khoảng cách/thời gian. Trả trung vị của tối đa 3 giá trị gần nhất. `prev` chỉ dời khi fix mới cách ≥ 1 s (fix dày vẫn so với fix cũ hơn); nếu một fix không cho ra giá trị mà giá trị hợp lệ gần nhất cách ≤ 3 s (theo thời gian fix) thì giữ nguyên trung vị cũ, quá 3 s mới xoá cửa sổ và trả null. |
| `alert-machine.ts` – `stepAlert(state, input)` | Hàm thuần, xem mục 4. |
| `voice.ts` | `alertText(action)`; `createVoice()` với `unlock()`, `speak(text)`. Dùng `speechSynthesis` với giọng `vi-*`; không có giọng tiếng Việt hoặc không có `speechSynthesis` → tiếng bíp WebAudio 880 Hz 0,3 s. |
| `useSpeedAlerts` | Hook ghép các module trên; nhận fix từ GPS thật (một `watchPosition` riêng, không sửa `useDriverTracking`) hoặc từ bộ mô phỏng. Nhớ trạng thái tắt tiếng trong `localStorage` khóa `speed-alerts-muted`. |

## 4. Quy tắc cảnh báo (`stepAlert`)

Đầu vào mỗi lần: `tMs`, `speedKmh | null`, `limit: { kmh, estimated } | null`.

- **Vượt tốc độ**: `speed > kmh + 5`. Bắt đầu đếm từ lần đầu vượt; vượt liên tục ≥ 5000 ms → `over = true`, phát `{ type: 'overspeed', kmh }`. Khi còn `over` và vượt: cứ ≥ 30000 ms kể từ lần phát trước thì phát lại.
- **Hết vượt**: `speed ≤ kmh + 2`, hoặc không có `limit`, hoặc không có tốc độ → `over = false`, xóa bộ đếm. Trong khoảng `(kmh+2, kmh+5]`: nếu đang `over` thì giữ nguyên; nếu chưa `over` thì xóa bộ đếm.
- **Đổi biển**: `limit.kmh` khác giới hạn đã chốt → làm ứng viên; ứng viên giữ nguyên ≥ 3000 ms → chốt; nếu `estimated = false` thì phát `{ type: 'limit', kmh }`. `limit = null` → xóa ứng viên (giữ giới hạn đã chốt).
- Tắt tiếng chỉ chặn giọng nói/bíp; trạng thái và giao diện không đổi.

Câu đọc: `overspeed` → "Quá tốc độ, giới hạn {kmh}"; `limit` → "Giới hạn {kmh}".

## 5. Giao diện

`SpeedPanel`: số tốc độ rất lớn (`data-testid="speed"`), biển tròn viền đỏ (`data-testid="speed-limit"`, `data-estimated`, `data-overspeed`): biển ước lượng viền nét đứt + chữ "TK"; không có giới hạn → biển xám "—"; ngoài tuyến → chữ "Ngoài tuyến". Khi `overspeed` nền đỏ nhấp nháy. Nút loa (`aria-label` "Tắt tiếng cảnh báo" / "Bật tiếng cảnh báo").

## 6. Chế độ mô phỏng `/trips/[id]/drive?sim=1`

- Trang đã yêu cầu chủ chuyến. Với `sim=1` hiển thị `SimConsole` thay `DriverConsole`; không gọi API vị trí, không đổi trạng thái chuyến; dải băng "MÔ PHỎNG — không gửi vị trí".
- Điều khiển: nút "Bắt đầu mô phỏng"/"Tạm dừng" (lần bấm đầu mở khóa âm thanh), thanh trượt tốc độ 0–140 km/h (`aria-label` "Tốc độ mô phỏng"), chọn tốc độ tua x1/x5/x20, ô "Nhảy tới km".
- Mỗi 500 ms thời gian thực: thời gian ảo tăng `500 × tua` ms, quãng đường tăng `tốc độ × thời gian ảo`; vị trí nội suy trên `geometry`; fix đưa vào `useSpeedAlerts` với `speedMps = tốc độ / 3,6`. Dừng ở cuối tuyến.

## 7. Tích hợp và tránh xung đột

GĐ1 vẫn đang được sửa trong worktree chính. Vì vậy:
- Toàn bộ logic nằm trong file mới (`src/lib/speed/*`, `src/lib/routing/road-class.ts`, `src/components/SpeedPanel.tsx`, `src/app/trips/[id]/drive/{SpeedAlerts,SimConsole,useSpeedAlerts}.tsx|ts`).
- File GĐ1 chỉ sửa tối thiểu: `mapbox.ts` (thêm `steps=true` + gọi `roadClassesFromLegs`), `fake.ts` (dữ liệu tốc độ cho E2E), `types.ts` (trường tùy chọn), `drive/page.tsx` (tính `SpeedRoute`, nhánh `sim`), `DriverConsole.tsx` (thay khối số tốc độ bằng `<SpeedAlerts>`).

## 8. Kiểm thử

- Unit: `road-class` (fixture có steps, step arrive, lệch số đoạn → null), `zones`, `lookup` (cửa sổ, quét lại, ngoài tuyến), `speed-source`, `alert-machine` (5 s, nhắc 30 s, ngưỡng trễ +2, đổi biển 3 s, biển ước lượng không đọc), `alertText`, `simulator` (nội suy).
- E2E: tạo chuyến bằng API với `ROUTING_PROVIDER=fake` (chặng 1 có `maxspeed` 50, chặng 2 `trunk` → 80 ước lượng), mở `?sim=1`, đặt 70 km/h, tua x20 → biển 50 chuyển `data-overspeed="true"` và `speechSynthesis.speak` được gọi với "Quá tốc độ, giới hạn 50".
