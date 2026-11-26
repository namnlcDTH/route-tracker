# Route Tracker

Ứng dụng theo dõi chuyến đi theo thời gian thực. Chủ xe (owner) tạo chuyến từ link Google Maps, tài xế mở trang lái trên điện thoại để gửi vị trí GPS, người thân mở link chia sẻ (không cần đăng nhập) để xem xe trên bản đồ, tiến độ, ETA từng điểm dừng và tóm tắt khi chuyến kết thúc.

- Thiết kế: [docs/superpowers/specs/2026-11-25-route-tracker-design.md](docs/superpowers/specs/2026-11-25-route-tracker-design.md)
- Kế hoạch triển khai: [docs/superpowers/plans/2026-11-25-route-tracker-phase1.md](docs/superpowers/plans/2026-11-25-route-tracker-phase1.md)

## Công nghệ

Next.js (App Router, Turbopack) + React + TypeScript, Tailwind, MapLibre GL, Supabase (Postgres, Auth magic link, Realtime), Mapbox Directions (tính đường, chỉ gọi từ server), idb-keyval (hàng đợi vị trí offline), Vitest, Playwright. Deploy trên Vercel.

## Chạy local

Yêu cầu: Node.js 20+, Docker Desktop đang chạy.

```bash
npm i
npx supabase start --agent no
npx supabase migration up --local   # lần đầu hoặc khi muốn làm sạch DB: npx supabase db reset
npx supabase status -o env          # lấy URL và các key
```

- `--agent no` tắt chế độ agent của Supabase CLI (không hỏi/không in định dạng dành cho AI agent), để lệnh chạy ổn định, không tương tác.
- Sao chép `.env.example` thành `.env.local`, điền `NEXT_PUBLIC_SUPABASE_ANON_KEY` (ANON_KEY), `SUPABASE_SERVICE_ROLE_KEY` (SERVICE_ROLE_KEY) từ lệnh `status`, `MAPBOX_ACCESS_TOKEN` (hoặc đặt `ROUTING_PROVIDER` để dùng nhà cung cấp giả khi dev), và `OWNER_EMAILS` là email chủ xe.
- Tạo tài khoản owner: `npx tsx scripts/create-owner.ts <email>`
- Chạy app: `npm run dev` rồi mở http://localhost:3000, đăng nhập bằng email owner. Email magic link xuất hiện trong Mailpit: http://127.0.0.1:54324

## Kiểm thử

- `npm test` — unit test (Vitest); `npm run typecheck`; `npm run lint`
- `npm run e2e` — Playwright, luồng trọn chuyến với routing giả và định vị giả lập (cần Supabase local đang chạy, dev server cổng 3000)
- `npm run smoke:mapbox` — gọi thật Mapbox Directions để kiểm tra token

## Triển khai production (runbook)

### 1. Supabase (project hosted)

1. Tạo project, region `ap-southeast-1` (Singapore).
2. `npx supabase link --project-ref <ref>` rồi `npx supabase db push`.
3. Authentication:
   - URL Configuration: Site URL là domain production; thêm Redirect URL `<prod>/auth/confirm`.
   - Tắt đăng ký tự do (Sign-ups disabled) — chỉ owner được tạo bằng script.
   - Email Templates → Magic Link: dán nội dung `supabase/templates/magic_link.html`.
   - Nên cấu hình custom SMTP (SMTP mặc định giới hạn rất thấp và dễ vào spam).
4. Realtime: cho phép public channels (người xem link chia sẻ nhận broadcast không cần đăng nhập).
5. Tạo owner: đặt biến môi trường production (`NEXT_PUBLIC_SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `OWNER_EMAILS`) trong shell rồi chạy `npx tsx scripts/create-owner.ts <email>`.

### 2. Mapbox

Tạo access token riêng cho production, chỉ cấp scope Directions, dùng ở server (không bao giờ đặt `NEXT_PUBLIC_`). Bật usage alert trong tài khoản Mapbox để tránh phát sinh chi phí ngoài ý muốn.

### 3. Vercel

Biến môi trường (Production):

| Biến | Ghi chú |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | URL project Supabase |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | anon key |
| `SUPABASE_SERVICE_ROLE_KEY` | chỉ server, tuyệt đối không lộ ra client |
| `MAPBOX_ACCESS_TOKEN` | token server-only ở mục 2 |
| `OWNER_EMAILS` | danh sách email owner, phân tách bằng dấu phẩy |
| `NEXT_PUBLIC_APP_URL` | domain production, dùng tạo link chia sẻ (thiếu sẽ có `console.error` khi khởi động) |

Không đặt `ROUTING_PROVIDER` ở production. Region function là `sin1` (khai báo trong `vercel.json`), gần Supabase Singapore.

## Checklist thử trên thiết bị thật

Làm trên iPhone (Safari) và Android (Chrome), dùng bản deploy HTTPS:

- [ ] Mở link magic link trong trình duyệt thật. Nếu app email mở trình duyệt riêng, nhấn giữ link → Mở trong Safari (iPhone) / mở bằng Chrome (Android), nếu không phiên đăng nhập sẽ không giữ.
- [ ] Trang lái: cấp quyền vị trí; khi bị từ chối, hướng dẫn hiển thị đúng.
- [ ] Màn hình luôn bật trong lúc chạy (cảnh báo nếu không giữ được).
- [ ] Tắt mạng/bật chế độ máy bay: số "điểm chờ gửi" tăng; bật lại mạng thì gửi bù và về 0.
- [ ] Mở link chia sẻ trên máy khác: xe di chuyển, ETA cập nhật, kết thúc chuyến hiện tóm tắt.
- [ ] Tạo lại link chia sẻ: link cũ báo không còn hiệu lực.
