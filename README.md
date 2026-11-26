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

- Supabase CLI 3.4 tự nhận biết khi được chạy bởi một coding agent và khi đó chỉ khởi động container database. `--agent no` tắt cơ chế nhận biết này để mọi service (Auth, Realtime, Studio, Mailpit…) đều được khởi động.
- Sao chép `.env.example` thành `.env.local`, điền `NEXT_PUBLIC_SUPABASE_ANON_KEY` (ANON_KEY), `SUPABASE_SERVICE_ROLE_KEY` (SERVICE_ROLE_KEY) từ lệnh `status`, `MAPBOX_ACCESS_TOKEN` (hoặc đặt `ROUTING_PROVIDER` để dùng nhà cung cấp giả khi dev), và `OWNER_EMAILS` là email chủ xe.
- Tạo tài khoản owner: `npx tsx scripts/create-owner.ts <email>`
- Chạy app: `npm run dev` rồi mở http://localhost:3000, đăng nhập bằng email owner. Email magic link xuất hiện trong Mailpit: http://127.0.0.1:54324

## Kiểm thử

- `npm test` — unit test (Vitest); `npm run typecheck`; `npm run lint`
- `npm run e2e` — Playwright, luồng trọn chuyến với routing giả và định vị giả lập (cần Supabase local đang chạy, dev server cổng 3000)
- `npm run smoke:mapbox` — gọi thật Mapbox Directions để kiểm tra token

## Triển khai production

Hướng dẫn từng bước (Supabase, Vercel, Mapbox, SMTP, Web Push, rollback, xử lý sự cố) nằm ở [docs/deploy.md](docs/deploy.md).
Tóm tắt: tạo project Supabase (Singapore) rồi `npx supabase db push`, cấu hình Auth (tắt đăng ký, template Magic Link) và tạo owner bằng `scripts/create-owner.ts`.
Sau đó import repo vào Vercel (production từ `master`), đặt biến môi trường theo `.env.example` và kiểm tra bằng checklist trong tài liệu.

## Checklist thử trên thiết bị thật

Làm trên iPhone (Safari) và Android (Chrome), dùng bản deploy HTTPS:

- [ ] Mở link magic link trong trình duyệt thật. Nếu app email mở trình duyệt riêng, nhấn giữ link → Mở trong Safari (iPhone) / mở bằng Chrome (Android), nếu không phiên đăng nhập sẽ không giữ.
- [ ] Trang lái: cấp quyền vị trí; khi bị từ chối, hướng dẫn hiển thị đúng.
- [ ] Màn hình luôn bật trong lúc chạy (cảnh báo nếu không giữ được).
- [ ] Tắt mạng/bật chế độ máy bay: số "điểm chờ gửi" tăng; bật lại mạng thì gửi bù và về 0.
- [ ] Mở link chia sẻ trên máy khác: xe di chuyển, ETA cập nhật, kết thúc chuyến hiện tóm tắt.
- [ ] Tạo lại link chia sẻ: link cũ báo không còn hiệu lực.
