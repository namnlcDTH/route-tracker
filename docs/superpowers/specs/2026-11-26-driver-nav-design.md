# Trang lái kiểu dẫn đường (turn-by-turn) — thiết kế

Ngày: 2026-11-26 · Nhánh: `feat/driver-nav` · Trạng thái: đã duyệt

## Mục tiêu

Khi chuyến đang chạy, trang lái `/trips/<id>/drive` trông và dùng như một ứng dụng dẫn đường: bản đồ 3D nghiêng bám theo xe, thẻ chỉ hướng rẽ, biển tốc độ, thanh giờ đến, tên đường đang đi và giọng nói tiếng Việt đọc chỉ dẫn. Không thêm dịch vụ bên ngoài mới, không thêm migration.

Ngoài phạm vi: tự tìm đường lại khi lệch tuyến, tìm kiếm, nhắn tin, thời tiết.

## 1. Dữ liệu chỉ đường

- `RouteResult` thêm trường tuỳ chọn `maneuvers?: Maneuver[]`, lưu trong `trips.route` (jsonb) — không migration. Chuyến cũ không có trường này.
- `Maneuver`:
  - `at`: chỉ số toạ độ trên `geometry` nơi diễn ra thao tác.
  - `type`: `depart | turn | continue | merge | on_ramp | off_ramp | fork | end_of_road | roundabout | rotary | exit_roundabout | new_name | notification | uturn | arrive_stop | arrive_final`.
  - `modifier?`: `uturn | sharp right | right | slight right | straight | slight left | left | sharp left`.
  - `exit?`: lối ra vòng xuyến (số).
  - `name`: tên đường sau thao tác (ưu tiên `name`, rỗng thì `ref`, ví dụ `QL1A`; có thể rỗng).
  - `stopSeq?`: với `arrive_*`, thứ tự điểm dừng.
  - `lanes?`: `{ indications: string[]; valid: boolean }[]` — lấy từ giao lộ cuối có `lanes` của bước trước đó; thiếu thì bỏ.
- Tách từ `steps` của Mapbox trong `buildRouteResult` bằng cùng cách đếm toạ độ như `legRoadClasses`: mỗi bước chiếm (số toạ độ − 1) đoạn; `at` = chỉ số đầu bước. Nếu tổng số đoạn không khớp thì không sinh `maneuvers` (không đoán). `arrive` của chặng cuối → `arrive_final`, các chặng khác → `arrive_stop`. `depart` của các chặng sau chặng đầu bị bỏ (trùng `arrive_stop`).
- `uturn` = `turn` có modifier `uturn`.
- Routing giả (`fake.ts`) sinh maneuver cho mỗi chặng (một chỗ rẽ phải giữa chặng + arrive) để E2E và chế độ mô phỏng có dữ liệu.

## 2. Logic thuần — `src/lib/nav/`

- `instructions.ts`
  - `maneuverText(m, stopName?)`: câu tiếng Việt ngắn cho thẻ, ví dụ "Rẽ phải vào Lê Lợi", "Chếch trái", "Quay đầu", "Vào vòng xuyến, lối ra thứ 2", "Nhập vào QL1A", "Đến điểm dừng 3: Kho Bình Dương", "Đến nơi".
  - `spokenText(m, distanceM | null, stopName?)`: thêm cụm khoảng cách đọc được: "500 mét nữa, rẽ phải vào Lê Lợi"; `null` → "Rẽ phải ngay".
  - `distanceText(m)`: `850 m`, `1,5 km`, `12 km` (làm tròn: < 1 km theo bội 50 m, < 10 km 1 chữ số thập phân).
  - `maneuverIcon(m)`: tên biểu tượng cho mũi tên (straight, slight-right, right, sharp-right, uturn, roundabout, merge, fork-left/right, arrive…).
- `guidance.ts`
  - Dựng sẵn `cum[]` (quãng đường tích luỹ theo toạ độ).
  - `guide(nav, seg, frac)` với `seg` là đoạn đã khớp (từ `createLimitTracker`) và `frac` vị trí trong đoạn → `{ next, distanceToNextM, after, currentName }`. `next` = maneuver đầu tiên có `at > seg` (với `at == seg+1` tính theo frac). `after` chỉ trả khi cách `next` < 1 km. `currentName` = tên của maneuver gần nhất `at <= seg`.
- `announcer.ts`
  - Máy trạng thái theo từng maneuver: tối đa 3 lần đọc — "xa", "gần", "ngay".
  - Ngưỡng theo tốc độ: ≥ 70 km/h → xa 2000 m, gần 500 m, ngay 80 m; còn lại → xa 500 m, gần 150 m, ngay 30 m.
  - Mỗi mốc chỉ đọc một lần; khi chuyển sang maneuver mới mới reset. Bỏ mốc "xa" nếu đã vào trong mốc "gần" ngay từ đầu. Khi lệch tuyến không đọc.

## 3. Giao diện

Chỉ áp dụng khi trạng thái chuyến là `active`; `planned`/`finished` giữ giao diện hiện tại.

- Bản đồ (`TripMap`) thêm chế độ camera `nav`: `pitch` 55°, `bearing` = hướng GPS (null hoặc tốc độ < 5 km/h thì dùng hướng của đoạn tuyến đang khớp), zoom theo tốc độ (≤ 30 km/h: 17, ≤ 60: 16, ≤ 90: 15, trên: 14.5), xe đặt ở khoảng 70% chiều cao màn hình (padding top). Kéo bản đồ → chuyển `free`; nút "Bám xe" quay lại `nav`.
- Nhà khối 3D: nếu style có source `openmaptiles` và source-layer `building`, thêm lớp `fill-extrusion` (chiều cao `render_height`, mờ 0.6) — chỉ ở chế độ lái.
- Tuyến xanh đậm, phần đã đi mờ; xe là mũi tên trắng (marker hiện có, xoay theo bearing tương đối).
- Lớp phủ:
  - Thẻ xanh trên trái: biểu tượng, khoảng cách lớn, tên đường; hàng làn (nếu có); dòng nhỏ "Sau đó …". Không có maneuver (chuyến cũ) → hiện điểm dừng tiếp theo + khoảng cách như cũ. Lệch tuyến → thẻ vàng "Đang lệch tuyến – quay lại lộ trình".
  - Biển tốc độ: vòng tròn viền đỏ có số giới hạn, ô bên cạnh là tốc độ hiện tại; quá tốc độ → ô đỏ. Giới hạn ước lượng → nét đứt như hiện tại.
  - Thanh dưới: giờ đến điểm cuối (lớn), "x phút · y km" còn lại, nút ^ mở/đóng bảng chi tiết (nội dung bảng hiện có: điểm dừng, số liệu, cảnh báo, nút Kết thúc).
  - Tên đường đang đi: viên giữa dưới, ẩn nếu rỗng.
  - Thanh nút trái: Bám xe/la bàn, Bật/tắt giọng, Xem toàn tuyến.
- Bố cục co giãn: dọc (điện thoại) — thẻ xanh full-width trên, thanh dưới full-width; ngang (máy tính bảng) — như ảnh mẫu.

## 4. Giọng nói

- Một `Voice` dùng chung cho chỉ đường và cảnh báo tốc độ (tạo ở `DriverConsole`, truyền xuống). Tắt tiếng ở nút trái tắt cả hai.
- Câu chỉ đường ưu tiên: nếu đang đọc cảnh báo tốc độ thì huỷ (`speechSynthesis.cancel`) và đọc chỉ đường; cảnh báo tốc độ không cắt ngang chỉ đường đang đọc.
- iOS: nút "Bật âm thanh" (chạm một lần) vẫn cần, như GĐ2.

## 5. Mô phỏng

`SimConsole` (`?sim=1`) dùng cùng lớp phủ dẫn đường với vị trí giả, để thử trên điện thoại mà không lái xe.

## 6. Kiểm thử

- Unit (vitest): tách maneuver từ fixture Mapbox có steps (khớp số đoạn, arrive_stop/arrive_final, lanes, không khớp → không sinh); `instructions`; `guidance`; `announcer` (ngưỡng theo tốc độ, mỗi mốc một lần, nhảy GPS lùi không đọc lại, lệch tuyến im lặng); fake provider có maneuver.
- E2E: luồng chuyến hiện có vẫn chạy; trang lái hiển thị thẻ chỉ đường từ routing giả.
- Thủ công: `?sim=1` trên điện thoại thật.
