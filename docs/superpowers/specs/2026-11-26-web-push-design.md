# Route Tracker GĐ3 — Web Push cho người thân

- Ngày: 2026-11-26
- Phụ thuộc: GĐ1 (`2026-11-25-route-tracker-design.md`), GĐ2 (`2026-11-26-speed-alerts-design.md`).
- Nhánh: `feat/web-push` (worktree `C:\Routing\Routing-web-push`), tách từ `feat/speed-alerts`.

## 1. Mục tiêu

Người thân mở link theo dõi `/t/[token]`, bấm **"Nhận thông báo"** một lần và nhận thông báo đẩy trên điện thoại/máy tính khi:

| Sự kiện | Khóa chống trùng | Nội dung (tiêu đề = tên chuyến) |
|---|---|---|
| Bắt đầu chuyến | `start` | "Đã khởi hành lúc HH:mm. Dự kiến đến nơi HH:mm." (bỏ vế sau nếu chưa có ETA) |
| Đến điểm dừng giữa (seq 1..n−2) | `arrive:<seq>` | "Đã đến {tên điểm} lúc HH:mm." |
| Rời điểm dừng giữa | `depart:<seq>` | "Đã rời {tên điểm} lúc HH:mm. Điểm tiếp theo: {tên}." |
| Còn ≤ 30 phút tới đích | `near_final` | "Còn khoảng {n} phút nữa đến {tên điểm cuối}." |
| Đến điểm cuối | `arrive_final` | "Đã đến nơi: {tên điểm cuối} lúc HH:mm." |
| Kết thúc chuyến | `finish` | "Chuyến đi đã kết thúc lúc HH:mm." — **chỉ gửi nếu chưa gửi `arrive_final`** |

Giờ hiển thị theo múi `Asia/Ho_Chi_Minh`. Không có sự kiện "mất tín hiệu" (không cần cron). Không gửi cho chủ chuyến. Không gửi khi rời điểm xuất phát (trùng với "Bắt đầu chuyến").

Ngoài phạm vi: Zalo/Telegram, chọn từng loại sự kiện, đăng ký một lần cho mọi chuyến, mất tín hiệu.

## 2. Dữ liệu

Migration mới:

```sql
create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips on delete cascade,
  endpoint text not null,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now(),
  unique (trip_id, endpoint)
);

create table public.trip_notifications (
  trip_id uuid not null references public.trips on delete cascade,
  event_key text not null,
  created_at timestamptz not null default now(),
  primary key (trip_id, event_key)
);

alter table public.push_subscriptions enable row level security;
alter table public.trip_notifications enable row level security;
-- Không có policy: chỉ service role (API server) đọc/ghi.
```

- `trip_notifications` là nhật ký chống trùng: một sự kiện chỉ được gửi khi `insert ... on conflict do nothing` chèn được dòng mới. Nhờ vậy lô vị trí gửi lại, request trùng hoặc hai request song song không gửi thông báo hai lần.
- Giới hạn 50 đăng ký mỗi chuyến.
- Khi chuyến kết thúc (sau khi gửi thông báo cuối) và khi tạo lại link chia sẻ: xóa toàn bộ `push_subscriptions` của chuyến. Link cũ bị thu hồi thì người có link cũ cũng không nhận thông báo nữa.

## 3. Phát hiện sự kiện (`src/lib/push/events.ts`, hàm thuần)

```ts
type TripEvent =
  | { type: 'start'; key: 'start'; at: string; etaFinalAt: string | null }
  | { type: 'arrive'; key: string /* arrive:<seq> */; seq: number; at: string }
  | { type: 'depart'; key: string /* depart:<seq> */; seq: number; at: string; nextSeq: number | null }
  | { type: 'near_final'; key: 'near_final'; minutes: number }
  | { type: 'arrive_final'; key: 'arrive_final'; at: string }
  | { type: 'finish'; key: 'finish'; at: string };

detectBatchEvents(prevStops: StopState[], nextStops: StopState[], next: ProgressState): TripEvent[]
plannedFinalEta(startIso: string, totalDurationS: number, stops: StopState[]): string
// = start + totalDurationS + tổng plannedDwellMin của các điểm giữa
```

Với một lô vị trí đã được áp dụng thành công:
- Với mỗi điểm dừng `seq` có `arrivedAt` chuyển từ null sang có giá trị: nếu `seq === n−1` → `arrive_final`; nếu `0 < seq < n−1` → `arrive:<seq>`.
- Với mỗi điểm dừng `0 < seq < n−1` có `departedAt` chuyển từ null sang có giá trị → `depart:<seq>`, `nextSeq` = `seq + 1` (điểm dừng kế tiếp theo kế hoạch, không phụ thuộc tiến độ cuối lô).
- `near_final`: nếu `next.etaFinalAt` và `next.lastFixAt` có giá trị, điểm cuối chưa có `arrivedAt` (trong `nextStops`), và `etaFinalAt − lastFixAt ≤ 30 phút`, và chuyến đã chạy ≥ 10 phút (`lastFixAt − started_at ≥ NEAR_FINAL_MIN_RUN_MIN`; tham số tuỳ chọn `opts.startedAt`, bỏ qua kiểm tra nếu thiếu) → `near_final` với `minutes = max(1, round(...))`. Trùng lặp được chặn bởi nhật ký nên điều kiện không cần "vượt ngưỡng".
- Thứ tự trả về: theo `seq` tăng dần, `near_final` cuối cùng; nếu cùng lô có `arrive_final` thì bỏ `near_final`.

Sự kiện `start` và `finish` được tạo trực tiếp trong API start/finish.

## 4. Gửi thông báo (`src/lib/push/`)

| File | Trách nhiệm |
|---|---|
| `events.ts` | `detectBatchEvents` (mục 3) |
| `message.ts` | `buildMessage(event, ctx) → { title, body, url, tag }`. `ctx` = tên chuyến, tên điểm dừng, share URL (`${NEXT_PUBLIC_APP_URL}/t/${token}`). `tag` = `trip-<tripId>` để thông báo mới thay thông báo cũ của cùng chuyến trên máy. |
| `endpoint.ts` | `isAllowedPushEndpoint(url)`: chỉ chấp nhận `https` với host thuộc dịch vụ push của trình duyệt: `fcm.googleapis.com`, `*.push.apple.com`, `updates.push.services.mozilla.com`, `*.notify.windows.com`. Chống SSRF vì server sẽ POST tới endpoint. |
| `sender.ts` | `PushSender` interface `send(sub, payload) → 'ok' \| 'gone' \| 'error'`. `WebPushSender` dùng thư viện `web-push` với VAPID; HTTP 404/410 → `'gone'`; timeout 10 s. `FakePushSender` (khi `PUSH_PROVIDER=fake`, cấm ở production) không gửi gì, trả `'ok'`. |
| `notify.ts` (server-only) | `notifyTrip(trip, events)`: với từng event (mỗi event có try/catch riêng): lấy danh sách đăng ký trước; nếu rỗng thì bỏ qua KHÔNG ghi nhật ký (lô/đăng ký sau vẫn có thể gửi); rồi `claimEvent(trip.id, key)` (insert nhật ký), không chèn được thì bỏ qua; chèn được thì gửi song song (`Promise.allSettled`); `'gone'` → xóa đăng ký đó. Lỗi không bao giờ ném ra ngoài (chỉ `console.error`). Việc gửi là best-effort: sự kiện đã claim mà gửi thất bại sẽ không được thử lại. `notifyTripFinished` quyết định theo CSDL: nếu điểm cuối đã có `arrivedAt` thì gửi `arrive_final` (nhật ký chặn trùng nếu lô vị trí đã gửi), ngược lại gửi `finish`; sau đó xoá mọi đăng ký của chuyến. |

Biến môi trường mới: `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` (dạng `mailto:` hoặc URL trang), `PUSH_PROVIDER` (tùy chọn, `fake` cho E2E). Thiếu khóa VAPID khi không ở chế độ fake → `notifyTrip` ghi log và bỏ qua, không làm hỏng API.

Payload gửi đi là JSON `{ title, body, url, tag }` (< 4 KB).

## 5. Tích hợp API (thay đổi tối thiểu file GĐ1)

- `POST /api/trips/[id]/start`: sau khi bắt đầu thành công, trong `after()` → `notifyTrip(trip, [{ key: 'start', at: now, etaFinalAt: <ETA từ planned durations: now + totalDurationS + tổng dwell> }])`.
- `POST /api/trips/[id]/positions`: khi `applied` thành công, trong `after()` → `notifyTrip(trip, detectBatchEvents(stopRows→StopState, result.stops, result.state))`.
- `POST /api/trips/[id]/finish`: trong `after()` → `notifyTrip(trip, [{ key: 'finish', at }])` nếu nhật ký chưa có `arrive_final`, sau đó xóa đăng ký của chuyến.
- `POST /api/trips/[id]/share-token`: sau khi đổi token → xóa đăng ký của chuyến.
- Mới `POST /api/t/[token]/push`: body là `PushSubscription.toJSON()` (`{ endpoint, keys: { p256dh, auth } }`), validate Zod + `isAllowedPushEndpoint`; chuyến không tồn tại → 404; chuyến `finished` → 409; vượt 50 đăng ký → 429; upsert theo `(trip_id, endpoint)` → 201.
- Mới `DELETE /api/t/[token]/push`: body `{ endpoint }` → xóa nếu có → 204.

## 6. Phía trình duyệt người thân

- `public/sw.js` (service worker, scope `/t/`): sự kiện `push` → `showNotification(title, { body, tag, data: { url }, icon: '/icon-192.png' })`; `notificationclick` → đóng, focus tab đang mở đúng URL hoặc mở URL mới.
- Manifest động `GET /t/[token]/manifest.webmanifest` (`display: standalone`, `start_url` và `scope` = `/t/[token]`, tên = tên chuyến, icon 192/512). Trang `/t/[token]` khai báo `<link rel="manifest">` qua metadata. Lý do: iOS chỉ cho Web Push khi trang được "Thêm vào Màn hình chính", và khi mở từ màn hình chính phải vào đúng link chuyến.
- Icon `public/icon-192.png`, `public/icon-512.png` (hình đơn giản, tạo bằng script, không dùng logo thương hiệu nào).
- Component `NotifyButton` trong trang người thân (chỉ khi chuyến `planned`/`active`):
  - Không hỗ trợ (`!('serviceWorker' in navigator) || !('PushManager' in window)`): nếu là iOS và chưa chạy standalone → hướng dẫn "Bấm nút Chia sẻ → Thêm vào MH chính, rồi mở từ biểu tượng mới để bật thông báo"; ngược lại → "Trình duyệt này không hỗ trợ thông báo".
  - Quyền `denied` → "Bạn đã chặn thông báo. Bật lại trong cài đặt trình duyệt."
  - Chưa đăng ký → nút "Nhận thông báo": đăng ký SW, xin quyền, `pushManager.subscribe({ userVisibleOnly: true, applicationServerKey })`, POST lên API.
  - Đã đăng ký (kiểm tra `getSubscription()` lúc tải trang) → "Đã bật thông báo" + nút "Tắt thông báo" (DELETE + `unsubscribe()`).
  - Lỗi mạng/API → thông báo lỗi ngắn, cho thử lại.

## 7. Kiểm thử

- Unit: `detectBatchEvents` (đến/rời giữa, bỏ seq 0 khi rời, điểm cuối, near_final ≤ 30 phút, bỏ near_final khi cùng lô có arrive_final, không có thay đổi → rỗng), `buildMessage` (từng loại, giờ VN), `isAllowedPushEndpoint` (host hợp lệ/không hợp lệ, http, IP, host giả mạo như `fcm.googleapis.com.evil.com`), `WebPushSender` (mock `web-push`: 201 → ok, 410 → gone, lỗi khác → error), validate body đăng ký.
- E2E (`PUSH_PROVIDER=fake`): người thân mở link → đăng ký qua API với endpoint `https://fcm.googleapis.com/fcm/send/e2e-...` (gọi trực tiếp API, vì Chromium headless không có dịch vụ push thật) → tài xế bắt đầu, đi tới điểm B, rời B, tới C, kết thúc → kiểm tra bảng `trip_notifications` có `start`, `arrive:1`, `depart:1`, `arrive_final` và **không** có `finish`; `push_subscriptions` của chuyến bị xóa sau khi kết thúc. Một test UI: nút "Nhận thông báo" hiển thị trên trang người thân khi chuyến chưa kết thúc.
