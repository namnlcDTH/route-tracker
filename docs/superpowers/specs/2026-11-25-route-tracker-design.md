# Route Tracker — Thiết kế

- Ngày: 2026-11-25
- Trạng thái: Đã duyệt thiết kế; đã đồng bộ với bản triển khai GĐ1 (các mục 2, 3, 6, 7, 9, 12)
- Phạm vi spec này: **Giai đoạn 1 (MVP)**. Giai đoạn 2–4 chỉ ghi định hướng.

## 1. Mục tiêu

Website hiển thị lịch trình lái xe được tạo từ link chỉ đường Google Maps, và cho người thân theo dõi vị trí xe theo thời gian thực qua một link bí mật.

- Người dùng chính (chủ chuyến / tài xế): một người, đăng nhập.
- Người xem: người thân/bạn bè, không đăng nhập, chỉ cần link.
- Dùng lại cho nhiều chuyến: mỗi chuyến tạo bằng cách dán link Google Maps.
- Nguồn GPS: trình duyệt trên điện thoại tài xế (Geolocation API).

### Ngoài phạm vi MVP
Nhiều người dùng/đăng ký tài khoản, nhiều xe trong một chuyến, phát lại hành trình, lưu vết GPS lâu dài, ETA có tính kẹt xe.

## 2. Công nghệ

| Thành phần | Lựa chọn |
|---|---|
| Web/API | Next.js 15 (App Router, TypeScript), deploy Vercel |
| CSDL, Auth, Realtime | Supabase (Postgres + RLS, Auth magic link email, Realtime Broadcast). Cấu hình Supabase CLI nằm ở `supabase/config.jsonc` (không phải `config.toml`) |
| Tính đường | Mapbox Directions API, profile `driving`, `geometries=geojson`, `overview=full`, `annotations=maxspeed,duration,distance` |
| Bản đồ | MapLibre GL JS + tile OpenFreeMap (OSM, không cần key) |
| Test | Vitest (unit), Playwright (E2E) |

Lý do dùng `driving` thay vì `driving-traffic`: `driving-traffic` giới hạn số điểm, tuyến thực tế có ≥ 6 điểm. Ở Việt Nam dữ liệu giao thông của Mapbox thưa nên chênh lệch không đáng kể.

Toàn bộ logic gọi dịch vụ tính đường nằm sau interface `RoutingProvider` (mục 5.2) để GĐ4 thay bằng Valhalla mà không sửa phần khác.

## 3. Kiến trúc

```
Điện thoại tài xế ──POST vị trí──▶ Next.js API (Vercel) ──▶ Supabase Postgres
   (/trips/[id]/drive)                  │                       │
                                        ├─ Mapbox Directions    └─ Realtime Broadcast
                                        │  (chỉ khi tạo chuyến)        │
Người thân ◀──────── /t/[token] ◀───────┴──────────────────────────────┘
```

- Mọi thao tác ghi đi qua API route của Next.js (server dùng Supabase service role sau khi kiểm tra quyền).
- Trình duyệt không bao giờ thấy Mapbox secret token hay service role key.
- Người xem nhận cập nhật qua kênh Realtime Broadcast tên `trip:<share_token>`; tên kênh không đoán được vì token 128-bit.
- Server phát broadcast qua REST (`POST {SUPABASE_URL}/realtime/v1/api/broadcast`, timeout 3 giây, best-effort: lỗi chỉ ghi log vì người xem có polling dự phòng). Việc phát được thực hiện **sau khi đã trả response** bằng `after()` của `next/server`, nên không làm chậm tài xế.
- Đăng nhập: tắt đăng ký tự do trên Supabase (`enable_signup = false`); user chủ chuyến được tạo bằng script `scripts/create-owner.ts <email>` (service role, `email_confirm: true`).

## 4. Đọc link Google Maps (`lib/gmaps-link`)

Đầu vào: link rút gọn `maps.app.goo.gl/...` hoặc link đầy đủ `maps.google.com/...` / `google.com/maps/dir/...`.

1. **Mở rộng link rút gọn** (server): request không theo redirect, đọc header `Location`, lặp tối đa 5 lần. Chỉ chấp nhận host `maps.app.goo.gl`, `goo.gl`, `maps.google.com`, `www.google.com`, `google.com` (chống SSRF).
2. **Dạng query** (`?saddr=...&daddr=...&geocode=...`):
   - Tên điểm: `saddr` là điểm đầu; `daddr` tách bằng ` to:` thành các điểm tiếp theo. Một phần tử có dạng `lat,lng` là điểm ghim không tên.
   - Tọa độ: `geocode` tách bằng `;`, mỗi phần tử là base64url protobuf. Byte `0x15` + 4 byte int32 little-endian = lat×10⁶; byte `0x1d` + 4 byte = lng×10⁶. Phần tử thứ i ứng với điểm thứ i.
   - Nếu số phần tử `geocode` khác số điểm, hoặc điểm nào thiếu tọa độ mà tên cũng không phải `lat,lng` → lỗi `UNRESOLVED_STOPS` kèm danh sách điểm thiếu.
3. **Dạng path** (`/maps/dir/A/B/.../data=...!1d<lng>!2d<lat>...`): tên lấy từ các đoạn path; tọa độ lấy từ các cặp `!1d`/`!2d` theo thứ tự.
4. **Không đọc được**: trả lỗi rõ ràng; UI cho nhập/sửa điểm thủ công (tên + tọa độ).
5. Không gọi Google Geocoding API trong MVP.

Kết quả: `ParsedStop[] = { name: string; lat: number; lng: number }[]` (≥ 2 điểm, ≤ 25 điểm — giới hạn Mapbox).

Fixture test bắt buộc: link `https://maps.app.goo.gl/VwHYsgi3VkJEBJX4A` (URL đã mở rộng lưu sẵn trong fixture, test không gọi mạng) phải cho đúng 6 điểm:

| # | Tên | lat | lng |
|---|---|---|---|
| 0 | 94 Tiền Cảng, Rạch Dừa, Hồ Chí Minh | 10.384023 | 107.107271 |
| 1 | Trạm Dừng Nghỉ FUTA, Xuân Hòa, Đồng Nai | 10.866546 | 107.560143 |
| 2 | 4584 GJ Trạm Dừng nghỉ TTC Vĩnh Hảo - Phan Thiết, Hàm Thuận Bắc, Lâm Đồng | 11.116112 | 108.156116 |
| 3 | 11.4675130,108.8213630 | 11.467513 | 108.821363 |
| 4 | Điểm dừng Trại Cá, Hòa Sơn, Nam Cam Ranh, Khánh Hòa | 11.879812 | 109.097928 |
| 5 | 989 Quang Trung, An Bình, Gia Lai | 13.962196 | 108.634915 |

## 5. Tạo chuyến và tính đường

### 5.1 Luồng
1. Chủ chuyến dán link → `POST /api/trips/parse` → trả `ParsedStop[]`.
2. UI hiển thị danh sách điểm trên bản đồ; cho sửa tên, xóa điểm, đặt `planned_dwell_min` (mặc định: điểm đầu/cuối 0, điểm giữa 15 phút), đặt tiêu đề và giờ xuất phát dự kiến (tùy chọn).
3. `POST /api/trips` → gọi `RoutingProvider.route(stops)` → lưu `trips` + `stops` với `status = 'planned'`.

### 5.2 `RoutingProvider`
```ts
interface RouteResult {
  geometry: [number, number][];   // [lng, lat] toàn tuyến
  segDistanceM: number[];         // độ dài từng đoạn giữa 2 toạ độ liên tiếp (length = geometry.length - 1)
  segDurationS: number[];         // thời gian từng đoạn
  segMaxspeedKmh: (number | null)[]; // null = không có dữ liệu
  legEndIndex: number[];          // chỉ số toạ độ kết thúc mỗi chặng (stop i → i+1)
  totalDistanceM: number;
  totalDurationS: number;
}
interface RoutingProvider { route(stops: { lat: number; lng: number }[]): Promise<RouteResult>; }
```
`MapboxRoutingProvider` ghép các mảng annotation của các leg thành mảng toàn tuyến. `maxspeed` của Mapbox có dạng `{speed, unit}` / `{unknown: true}` / `{none: true}` → quy về km/h hoặc `null`.

## 6. Dữ liệu (Supabase)

```sql
trips (
  id uuid pk default gen_random_uuid(),
  owner_id uuid not null references auth.users,
  title text not null,
  source_url text,
  status text not null check (status in ('planned','active','finished')) default 'planned',
  share_token text not null unique,          -- 22 ký tự base64url, 128-bit ngẫu nhiên
  planned_start_at timestamptz,
  started_at timestamptz,
  finished_at timestamptz,
  route jsonb not null,                      -- RouteResult
  total_distance_m int not null,
  total_duration_s int not null,
  created_at timestamptz not null default now()
)

stops (
  id uuid pk default gen_random_uuid(),
  trip_id uuid not null references trips on delete cascade,
  seq int not null,                          -- 0..n-1
  name text not null,
  lat double precision not null,
  lng double precision not null,
  planned_dwell_min int not null default 0,
  route_index int not null,                  -- chỉ số toạ độ trên route gần stop nhất
  arrived_at timestamptz,
  departed_at timestamptz,
  unique (trip_id, seq)
)

positions (
  id bigint generated always as identity pk,
  trip_id uuid not null references trips on delete cascade,
  lat double precision not null,
  lng double precision not null,
  speed_kmh real,
  heading real,
  accuracy_m real,
  recorded_at timestamptz not null,          -- thời điểm GPS trên điện thoại
  received_at timestamptz not null default now(),
  unique (trip_id, recorded_at)              -- unique index; gửi lại cùng lô không tạo bản ghi trùng
)

trip_progress (
  trip_id uuid pk references trips on delete cascade,
  lat double precision, lng double precision,
  speed_kmh real, heading real,
  last_fix_at timestamptz,
  distance_done_m int not null default 0,
  current_stop_seq int,                      -- đang ở điểm dừng này (null nếu đang chạy)
  next_stop_seq int,
  off_route boolean not null default false,
  off_route_streak int not null default 0,   -- số điểm liên tiếp cách tuyến > 300 m, lưu qua các lô
  eta_next_at timestamptz,
  eta_final_at timestamptz,
  updated_at timestamptz not null default now()
)
```

- RLS: `trips`, `stops`, `positions`, `trip_progress` — chỉ `owner_id = auth.uid()` được đọc/ghi qua client. Người xem đọc qua API route dùng service role sau khi khớp `share_token`.
- **RPC `apply_position_batch(p_trip, p_positions, p_progress, p_stops) → boolean`** ghi nguyên tử một lô (insert `positions` với `on conflict do nothing`, upsert `trip_progress`, cập nhật `stops`) trong một transaction:
  - khóa dòng `trips` (`for update`) để tuần tự hóa với `finish`;
  - chỉ ghi khi `status = 'active'`, ngược lại trả `false`;
  - từ chối lô cũ: nếu `last_fix_at` mới ≤ `trip_progress.last_fix_at` đã lưu thì trả `false` (hai lô song song/đến muộn không ghi đè tiến độ mới hơn);
  - `revoke` khỏi `public`, `anon`, `authenticated`; chỉ `service_role` được `execute`.
  Khi RPC trả `false`, API trả 409 nếu chuyến không còn `active`; nếu chuyến vẫn `active` (lô cũ) thì trả 200 và không phát snapshot.
- Khi chuyến chuyển sang `finished`: xóa toàn bộ `positions` của chuyến; giữ `trips`, `stops` (giờ đến/đi), `trip_progress` làm tóm tắt.

## 7. Các trang

### 7.1 `/` — Bảng điều khiển (yêu cầu đăng nhập)
- Đăng nhập bằng magic link email. Chỉ email trong biến môi trường `OWNER_EMAILS` mới được gửi link (luôn trả cùng một thông báo để không lộ email hợp lệ); đăng ký tự do bị tắt, user chủ chuyến tạo bằng script (mục 3).
- Link trong email trỏ tới `/auth/confirm?token_hash=...&type=...`. Trang này (GET) chỉ hiển thị nút "Đăng nhập"; token chỉ bị tiêu thụ khi người dùng bấm (POST, server action), để bộ quét link của email/tin nhắn không làm hết hạn link.
- Danh sách chuyến (tiêu đề, trạng thái, ngày). Nút "Tạo chuyến".
- Chi tiết chuyến: nút copy link chia sẻ, nút "Mở trang tài xế", nút "Tạo lại link chia sẻ" (đổi `share_token`).

### 7.2 `/trips/new` — Tạo chuyến
Ô dán link → xem trước điểm trên bản đồ + bảng sửa điểm (mục 5.1) → "Tạo chuyến".

### 7.3 `/trips/[id]/drive` — Trang tài xế (yêu cầu đăng nhập, chủ chuyến)
- Nút **Bắt đầu chuyến** (→ `status = active`, `started_at`) và **Kết thúc chuyến** (xác nhận 2 bước).
- `navigator.geolocation.watchPosition` với `enableHighAccuracy: true`.
- Quy tắc lấy mẫu: ghi một điểm khi *(≥ 5 giây **và** ≥ 50 m)* kể từ điểm ghi trước, **hoặc** ≥ 28 giây (ngưỡng heartbeat 28 s cho chu kỳ 30 s để nhịp lệch sớm không bị bỏ). Khi đứng yên `watchPosition` gần như không phát sự kiện nên cứ 30 giây gọi thêm `getCurrentPosition`.
- Chuẩn hóa ở máy tài xế trước khi xếp hàng: bỏ fix có lat/lng/timestamp không hợp lệ; `speed` âm → `null` (trên 100 m/s thì kẹp 100), `heading` ngoài [0, 360] và `accuracy` < 0 → `null`; bỏ fix có `accuracy > 100 m` (khớp bộ lọc ở server).
- Hàng đợi IndexedDB (idb-keyval) lưu `{nextSeq, items:[{seq, p}]}`; mỗi điểm có `seq` tăng đơn điệu, xóa theo danh tính (`seq ≤ throughSeq`) chứ không theo số lượng nên xóa trùng một lô không làm mất điểm mới. Mọi thao tác hàng đợi chạy tuần tự; đọc được định dạng mảng cũ.
- Gửi theo lô `POST /api/trips/[id]/positions` (mảng ≤ 50 điểm, timeout 15 giây) bằng **sender single-flight**: gọi chồng nhau nhận lại cùng một promise; vòng gửi 3 giây và nút kết thúc dùng chung. 409/404 → dừng và xóa hàng đợi; 400 → bỏ lô; 401/403 → giữ hàng đợi và hiện banner phiên đăng nhập hết hạn; lỗi mạng/5xx → thử lại vòng sau.
- Chỉ một tab được gửi vị trí cho mỗi chuyến: giữ Web Lock `driver-<tripId>`; tab thứ hai hiện thông báo đang mở ở tab khác và tự tiếp quản khi tab kia đóng. Không có Web Locks API thì coi như đã giữ khóa.
- **Kết thúc chuyến**: bấm lần 1 → xác nhận (tự reset sau vài giây) → bấm lần 2 sẽ *drain* hàng đợi (tối đa 60 giây, dừng sớm khi retry/hết phiên/chuyến đã dừng) rồi mới gọi `finish`. Nếu còn điểm chưa gửi được, hiện số điểm còn lại và cần bấm thêm một lần để kết thúc và bỏ chúng. Unmount giữa chừng thì hủy an toàn, không gọi `finish`.
- Wake Lock API giữ màn hình sáng; nếu trình duyệt không hỗ trợ, hiện cảnh báo "Giữ màn hình bật trong suốt chuyến đi".
- Hiển thị: tốc độ hiện tại (chữ lớn), điểm dừng tiếp theo + km còn lại, trạng thái gửi (đã gửi / đang chờ N điểm).

### 7.4 `/t/[token]` — Trang người thân (công khai, có token)
- Token sai → 404.
- Bản đồ: tuyến đường, marker các điểm dừng (đánh số), marker xe xoay theo hướng.
- Timeline: mỗi điểm dừng hiển thị trạng thái (đã qua lúc HH:mm / đang nghỉ từ HH:mm / dự kiến HH:mm).
- ETA đến điểm tiếp theo và đến đích; km đã đi / tổng km.
- "Cập nhật X giây trước". Nếu `last_fix_at` cũ hơn 3 phút: "Mất tín hiệu từ HH:mm"; khi đó các ETA được gắn nhãn "(ước tính)".
- Trạng thái chuyến chỉ tiến, không lùi (`planned` < `active` < `finished`): snapshot đến muộn có trạng thái thấp hơn trạng thái đang hiển thị (từ Realtime hoặc polling) bị bỏ qua (`lib/viewer/merge.ts`).
- `planned`: hiển thị lộ trình + "Chưa khởi hành". `finished`: chỉ hiển thị tóm tắt (giờ xuất phát, giờ đến từng điểm, tổng km, tổng thời gian); không hiển thị vị trí.
- Nhận cập nhật qua Realtime Broadcast; nếu kênh mất kết nối thì gọi `GET /api/t/[token]` mỗi 15 giây.
- Thẻ `<meta name="robots" content="noindex">`.

## 8. API

| Method | Path | Quyền | Mô tả |
|---|---|---|---|
| POST | `/api/trips/parse` | chủ | `{url}` → `ParsedStop[]` |
| POST | `/api/trips` | chủ | tạo chuyến, gọi routing |
| POST | `/api/trips/[id]/start` | chủ | planned → active |
| POST | `/api/trips/[id]/finish` | chủ | active → finished, xóa positions |
| POST | `/api/trips/[id]/share-token` | chủ | tạo token mới |
| POST | `/api/trips/[id]/positions` | chủ | nhận lô vị trí, xử lý mục 9 |
| GET | `/api/t/[token]` | công khai | trạng thái hiện tại cho người xem |

Mọi input được validate bằng Zod. Positions chỉ được nhận khi chuyến `active`. `start`/`finish` an toàn khi gọi lại (retry-safe): `finish` xóa `positions` bất cứ khi nào chuyến đã `finished`, kể cả khi đã kết thúc từ lần gọi trước.

## 9. Xử lý một lô vị trí (`lib/progress`)

Với mỗi điểm theo thứ tự `recorded_at` tăng dần (bỏ điểm không mới hơn `last_fix_at`):

0. **Lọc thời gian**: bỏ điểm có `recorded_at` < `started_at` của chuyến (điểm cũ còn trong hàng đợi từ lần chạy trước) hoặc > `now + 2 phút` (đồng hồ điện thoại sai, tránh đóng băng `last_fix_at`).
1. **Lọc**: bỏ nếu `accuracy_m > 100`.
2. **Tốc độ**: dùng `coords.speed` (m/s → km/h) nếu có; nếu null thì tính từ khoảng cách/thời gian so với điểm hợp lệ trước đó.
3. **Chiếu lên tuyến**: tìm đoạn gần nhất trên `route.geometry`, chỉ tìm trong cửa sổ từ đoạn đã đạt trước đó **−20 đoạn** (không lùi xa, tránh nhảy sang chiều ngược lại ở đoạn đường song song) đến phía trước **giới hạn theo tốc độ hợp lý**: `ahead = max(500 m, Δt·45 m/s + 2·accuracy)` tính từ `distance_done_m` (Δt = giây kể từ `last_fix_at`). Ở điểm đầu tiên (chưa có `last_fix_at`) tìm trên **toàn tuyến**. Tính `distance_done_m` = tổng `segDistanceM` trước đoạn đó + phần đã đi trên đoạn. `distance_done_m` không giảm.
4. **Lệch tuyến**: khoảng cách tới tuyến > 300 m trong ≥ 3 điểm liên tiếp → `off_route = true`; quay lại < 150 m → `false`. Khi lệch tuyến, ETA vẫn tính theo điểm chiếu gần nhất.
5. **Đến/rời/bỏ qua điểm dừng** (chỉ xét `next_stop_seq`):
   - Đến: khoảng cách thẳng tới stop ≤ 300 m **và** vị trí dọc tuyến cách vị trí stop dọc tuyến ≤ 500 m (loại trường hợp chỉ đi ngang qua gần stop trên một đoạn đường khác) → `arrived_at` (nếu chưa có), `current_stop_seq = seq` và **đặt ngay `next_stop_seq = seq + 1`** (`null` nếu là điểm cuối).
   - Rời: đang ở stop và `khoảng cách − accuracy_m > 400 m` → `departed_at`, `current_stop_seq = null` (sai số GPS lớn không gây rời giả).
   - Bỏ qua: nếu chưa tới mà `distance_done_m` vượt vị trí dọc tuyến của stop > 1000 m thì chuyển `next_stop_seq` sang điểm sau (stop đó không có `arrived_at`; lặp được cho nhiều stop liên tiếp).
   - Điểm đầu: `arrived_at = started_at`, `departed_at` khi rời > 400 m. Đến điểm cuối: không tự kết thúc chuyến; trang tài xế gợi ý "Bạn đã đến nơi — Kết thúc chuyến?".
6. **ETA**:
   - `remaining_s` = tổng `segDurationS` từ vị trí chiếu tới `legEndIndex` của chặng cần tính (tỉ lệ phần còn lại trên đoạn hiện tại).
   - Cộng `planned_dwell_min` của các điểm dừng trung gian chưa tới; nếu đang ở điểm dừng thì cộng phần dwell còn lại `max(0, dwell − thời gian đã nghỉ)`.
   - `eta = recorded_at` của điểm cuối cùng trong lô + tổng trên.
7. Ghi các điểm đã chấp nhận, `trip_progress` và các `stops` thay đổi bằng RPC `apply_position_batch` (mục 6), rồi — chỉ khi RPC trả `true` — broadcast snapshot người xem lên `trip:<share_token>` bằng `after()` (mục 3).

Các hàm ở mục này là hàm thuần (không I/O) để unit test.

## 10. Xử lý lỗi

| Tình huống | Xử lý |
|---|---|
| Link không phải Google Maps / không mở rộng được | 400 + thông báo; cho nhập điểm thủ công |
| Mapbox lỗi / quota | Không tạo chuyến; báo lỗi, cho thử lại. Không có chuyến thiếu route |
| Trình duyệt từ chối quyền vị trí | Trang tài xế hiện hướng dẫn bật lại cho iOS Safari / Android Chrome |
| Mất mạng ở tài xế | Lưu IndexedDB, gửi bù; hiển thị số điểm đang chờ |
| Không có vị trí mới > 3 phút | Người xem thấy "Mất tín hiệu từ HH:mm" |
| Mất Realtime ở người xem | Polling 15 giây |
| Gửi positions khi chuyến không `active` | 409 |

## 11. Kiểm thử

- **Unit (Vitest)**: `gmaps-link` (fixture link mục 4, dạng path, link lỗi, host lạ); chuyển đổi annotation Mapbox → `RouteResult` (fixture JSON); `progress` (chiếu tuyến, không lùi, lệch tuyến, đến/rời điểm dừng, ETA có dwell).
- **E2E (Playwright)**: tạo chuyến từ fixture (Mapbox được mock), mở trang tài xế với geolocation giả lập chạy dọc tuyến, trang người xem cập nhật vị trí + timeline; kết thúc chuyến → trang người xem chỉ còn tóm tắt.

## 12. Cấu hình

`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `MAPBOX_ACCESS_TOKEN` (chỉ server), `OWNER_EMAILS`, `NEXT_PUBLIC_APP_URL`.

Supabase CLI: `supabase/config.jsonc` (`enable_signup = false`, `additional_redirect_urls` gồm `/auth/confirm`), `supabase/templates/magic_link.html`, các migration trong `supabase/migrations/`.

## 13. Các giai đoạn sau (định hướng, không thuộc MVP)

- **GĐ2 – Cảnh báo tốc độ cho tài xế**: trang tài xế tải `segMaxspeedKmh` lúc bắt đầu, tra đoạn gần nhất trên máy (không gọi server), hiển thị biển giới hạn lớn và đọc cảnh báo bằng Web Speech API tiếng Việt khi vượt > 5 km/h trong ≥ 5 giây. Đoạn thiếu dữ liệu dùng mặc định theo loại đường (Thông tư 38/2024/TT-BGTVT), ghi rõ "tham khảo".
- **GĐ3 – Web Push cho người thân**: đăng ký nhận thông báo trên `/t/[token]`; sự kiện: đến điểm dừng, còn 30 phút tới đích, mất tín hiệu > 10 phút.
- **GĐ4 – Valhalla tự host**: `ValhallaRoutingProvider` thay `MapboxRoutingProvider`; dùng `trace_attributes` để lấy giới hạn tốc độ theo vết GPS thật.
