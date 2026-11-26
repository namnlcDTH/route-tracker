# Hướng dẫn triển khai production — Route Tracker

Tài liệu từng bước để đưa Route Tracker lên production với Vercel + Supabase + Mapbox. Các mục "GĐ2/GĐ3" chỉ áp dụng khi nhánh tương ứng đã được merge.

> Giá, hạn mức và tên menu của các dịch vụ bên thứ ba thay đổi thường xuyên. Mọi chỗ ghi "kiểm tra lại bảng giá hiện tại" cần đối chiếu trên trang chính thức trước khi quyết định. Tên menu dưới đây chỉ mang tính mô tả.

## 0. Tổng quan kiến trúc deploy

```
Trình duyệt (owner / tài xế / người xem) ──HTTPS──▶ Vercel (Next.js, region sin1)
                                                     ├──▶ Supabase (Postgres + RLS, Auth, Realtime) — Singapore
                                                     └──▶ Mapbox Directions (chỉ gọi từ server)
Người xem ◀── Realtime Broadcast (kênh trip:<share_token>) ── Supabase
```

- Mapbox chỉ được gọi từ server; token không bao giờ lộ ra trình duyệt.
- Server phát snapshot cho người xem qua REST của Realtime bằng service role key; người xem còn có polling dự phòng 15 giây.

### Nhánh nào là production

Các giai đoạn merge theo thứ tự: `feat/route-tracker-phase1` → `feat/speed-alerts` (GĐ2) → `feat/web-push` (GĐ3) → `master`. **Production deploy từ `master`.** GĐ2 không thêm biến môi trường hay migration; GĐ3 thêm 3 biến VAPID và 1 migration (mục 4).

### Repo chưa có remote — tạo repo GitHub private

```powershell
git remote -v                                   # trống = chưa có remote
gh auth login                                   # nếu chưa đăng nhập GitHub CLI
git checkout master                             # sau khi đã merge các nhánh phase (hoặc tạo master từ nhánh hiện tại)
gh repo create <ten-repo> --private --source . --remote origin --push
git push -u origin --all                        # đẩy cả các nhánh phase để Vercel tạo Preview nếu cần
```

Không có `gh`: tạo repo private trên github.com, rồi `git remote add origin <url>` và `git push -u origin --all`.

- [ ] Repo private đã có remote `origin`, nhánh `master` đã được đẩy lên

## 1. Chuẩn bị tài khoản và chi phí

| Dịch vụ | Cần biết | Gợi ý |
| --- | --- | --- |
| Supabase | Gói Free: project bị **tạm dừng (pause) sau khoảng 7 ngày không hoạt động**; dung lượng DB khoảng 500 MB; Realtime có giới hạn kết nối/tin nhắn đồng thời. Chuyến đi diễn ra không đều nên dễ bị pause giữa các chuyến. | Dùng gói Pro cho dùng thật, hoặc chấp nhận phải vào dashboard bấm Restore trước mỗi chuyến (mục 8). Kiểm tra lại bảng giá hiện tại. |
| Vercel | Gói Hobby chỉ dành cho cá nhân/phi thương mại. Function chạy ở region khai báo trong `vercel.json` (`sin1`, Singapore). | Dùng cho công ty/kinh doanh thì chọn Pro. Kiểm tra lại bảng giá hiện tại. |
| Mapbox | Gói free có hạn mức Directions API mỗi tháng; **bắt buộc có thẻ thanh toán** khi đăng ký; vượt hạn mức sẽ tính phí. | Đặt cảnh báo usage ngay (mục 3). Kiểm tra lại bảng giá hiện tại. |
| SMTP (tùy chọn nhưng nên có) | Email mặc định của Supabase bị giới hạn rất thấp và chỉ để thử nghiệm; dễ vào spam. | Resend, SendGrid hoặc Brevo (có gói free). Cần xác minh domain gửi (SPF/DKIM). |
| Domain (tùy chọn) | Nên dùng domain riêng cho link chia sẻ gọn và email gửi từ cùng domain. | Mua ở nhà đăng ký bất kỳ, trỏ DNS về Vercel (mục 5). |

- [ ] Có tài khoản Supabase, Vercel, Mapbox, GitHub; đã chọn gói phù hợp

## 2. Supabase

### 2.1 Tạo project

1. Dashboard Supabase → New project. Region: **Southeast Asia (Singapore)** (`ap-southeast-1`), cùng vùng với function Vercel `sin1`.
2. Đặt Database password mạnh và lưu vào trình quản lý mật khẩu (cần cho `db push`).
3. Ghi lại **project ref** (chuỗi trong URL dashboard / Project URL `https://<ref>.supabase.co`).

### 2.2 Lấy khóa API — dùng khóa JWT legacy

Vào Project Settings → API Keys → tab **Legacy API keys** và lấy:

- `anon` (public) → `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `service_role` (secret) → `SUPABASE_SERVICE_ROLE_KEY`

**Quan trọng:** dùng khóa JWT legacy `anon` và `service_role`. App và lệnh broadcast qua REST của Realtime (`/realtime/v1/api/broadcast`, gửi khóa ở cả `apikey` và `Authorization: Bearer`) đã được kiểm thử với loại khóa này. Chưa kiểm thử với khóa kiểu mới (`sb_publishable_…` / `sb_secret_…`), nên đừng dùng. `service_role` bỏ qua RLS: chỉ đặt ở server, không bao giờ để lộ ra client hay commit lên git.

### 2.3 Áp dụng migration

```powershell
npx supabase login
npx supabase link --project-ref <ref>        # hỏi Database password
npx supabase db push                          # liệt kê migration sẽ chạy, xác nhận Y
```

Giai đoạn 1 có **4 migration**: `20261125000000_init`, `20261126000000_positions_unique`, `20261126010000_apply_position_batch`, `20261126020000_apply_position_batch_hardening`. GĐ3 thêm **1 migration** `20261126030000_web_push` (chạy lại `db push` sau khi merge). Cuối cùng là `20261126040000_api_role_grants`: project Supabase mới không còn tự cấp quyền SELECT/INSERT/UPDATE/DELETE cho `service_role`/`authenticated`, thiếu migration này API server sẽ lỗi `permission denied for table trips`. Migration chỉ đi tiến; sao lưu trước khi push (mục 9).

- [ ] `db push` thành công; trong Table Editor thấy các bảng `trips`, `stops`, `positions`, `trip_progress`

### 2.4 Cấu hình Authentication

Cấu hình local nằm ở `supabase/config.jsonc`, còn project hosted phải chỉnh trên dashboard (mục Authentication). Các mục sau tương ứng với cấu hình local:

| Mục | Giá trị production |
| --- | --- |
| URL Configuration → Site URL | `https://<domain-production>` (không có dấu `/` cuối) |
| URL Configuration → Redirect URLs | `https://<domain-production>/auth/confirm` |
| Sign In / Providers → "Allow new users to sign up" | **TẮT** (chỉ owner tạo bằng script; tương ứng `enable_signup: false`) |
| Anonymous sign-ins | Tắt |
| Email → Confirm email | Giữ bật; user tạo bằng script đã được xác nhận sẵn |

**Email template "Magic Link"** (Authentication → Email Templates): đặt Subject, ví dụ `Đăng nhập Route Tracker`, và dán nguyên nội dung `supabase/templates/magic_link.html` vào phần Body. Link trong template **bắt buộc** có dạng:

```
{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=email
```

Lý do: mở link này chỉ hiển thị trang "Xác nhận đăng nhập"; token chỉ bị tiêu thụ khi người dùng bấm nút (form POST tới server action `confirmLogin`). Nếu dùng `{{ .ConfirmationURL }}` mặc định thì các bộ quét link của ứng dụng email (Outlook Safe Links, Gmail…) có thể mở link trước và làm token hết hiệu lực, người dùng sẽ gặp `/login?error=link`. Link cũng dùng `{{ .SiteURL }}` nên **Site URL phải đúng domain production**.

**Custom SMTP** (Project Settings / Authentication → SMTP Settings, bật "Enable custom SMTP"):

| Trường | Ví dụ |
| --- | --- |
| Sender email | `no-reply@<domain-cua-ban>` (đã xác minh với nhà cung cấp) |
| Sender name | `Route Tracker` |
| Host / Port | theo nhà cung cấp, thường `465` (SSL) hoặc `587` (STARTTLS) |
| Username / Password | thông tin SMTP/API key của nhà cung cấp |

Sau khi bật SMTP, vào mục Rate Limits của Authentication để nâng "emails sent per hour" lên mức hợp lý (mặc định rất thấp), vì giới hạn local trong `config.jsonc` chỉ là 2 email/giờ.

#### Đăng nhập bằng Google (tuỳ chọn)

Nút "Đăng nhập bằng Google" chỉ hiện khi đặt `NEXT_PUBLIC_AUTH_GOOGLE=1`. Đăng nhập Google **không mở đăng ký tự do**: vẫn phải giữ "Allow new users to sign up" ở trạng thái tắt. Supabase tự gắn tài khoản Google vào user owner có **cùng địa chỉ Gmail**, nên user owner (mục 2.6) phải được tạo bằng chính Gmail đó, và Gmail đó phải có trong `OWNER_EMAILS`. Gmail không có tài khoản sẽ bị Supabase từ chối ("Signups not allowed"). Gmail có tài khoản nhưng không thuộc `OWNER_EMAILS` sẽ bị đăng xuất ngay. Cả hai trường hợp đều được đưa về `/login?error=not-owner`.

1. **Google Cloud Console** → APIs & Services:
   - **OAuth consent screen:** User type External, điền tên ứng dụng và email hỗ trợ. Chỉ cần scope `openid`, `email`, `profile`. Khi còn ở chế độ *Testing*, thêm Gmail owner vào **Test users**.
   - **Credentials → Create credentials → OAuth client ID**, loại **Web application**:
     - Authorized JavaScript origins: `https://<domain-production>`
     - Authorized redirect URIs: `https://<project-ref>.supabase.co/auth/v1/callback` (lấy chính xác từ Supabase → Authentication → Sign In / Providers → Google → *Callback URL*)
2. **Supabase** → Authentication → Sign In / Providers → **Google**: bật, dán *Client ID* và *Client Secret*, rồi Save.
3. **Supabase** → URL Configuration → Redirect URLs: thêm `https://<domain-production>/auth/callback` (bên cạnh `/auth/confirm`).
4. **Vercel**: đặt `NEXT_PUBLIC_AUTH_GOOGLE=1`, rồi **Redeploy**, vì biến `NEXT_PUBLIC_*` được nhúng lúc build.

**Chạy local:** tạo OAuth client thứ hai (hoặc thêm vào client cũ) với redirect URI `http://127.0.0.1:54321/auth/v1/callback`. Ghi `SUPABASE_AUTH_EXTERNAL_GOOGLE_CLIENT_ID=…` và `SUPABASE_AUTH_EXTERNAL_GOOGLE_SECRET=…` vào `supabase/.env` (đã được gitignore). Trong `supabase/config.jsonc`, đổi `auth.external.google.enabled` thành `true`, chạy `supabase stop && supabase start`, rồi đặt `NEXT_PUBLIC_AUTH_GOOGLE=1` trong `.env.local`. Owner local cũng phải là Gmail thật có trong `OWNER_EMAILS`.

### 2.5 Realtime

Người xem link chia sẻ không đăng nhập và nhận broadcast trên kênh **public** (`private: false`). Trong mục Realtime → Settings, **không bật chế độ chỉ cho phép private channel / không tắt "Allow public access"**. Tên kênh `trip:<share_token>` không đoán được vì token 128-bit.

### 2.6 Tạo tài khoản owner

Script dùng `createUser` với `email_confirm: true`, từ chối email không có trong `OWNER_EMAILS` (trừ khi thêm `--force`). Đặt biến production trong phiên PowerShell hiện tại (không ghi vào file):

```powershell
$env:NEXT_PUBLIC_SUPABASE_URL = "https://<ref>.supabase.co"
$env:SUPABASE_SERVICE_ROLE_KEY = "<service_role legacy key>"
$env:OWNER_EMAILS = "chu-xe@congty.vn"
npx tsx scripts/create-owner.ts chu-xe@congty.vn
# Lặp lại cho từng owner (thêm vào OWNER_EMAILS, ngăn cách bằng dấu phẩy)
Remove-Item Env:SUPABASE_SERVICE_ROLE_KEY, Env:NEXT_PUBLIC_SUPABASE_URL, Env:OWNER_EMAILS
```

Lưu ý: script nạp thêm `.env.local` nếu có (`loadEnvConfig`); biến đã đặt trong shell được ưu tiên. Tránh để `.env.local` trỏ nhầm sang project khác khi chạy.

- [ ] Owner đã được tạo (Authentication → Users thấy email)

### 2.7 Sao lưu

Gói Free không có backup tự động đáng tin cậy; gói Pro có backup hằng ngày (kiểm tra lại bảng giá hiện tại). Trước mỗi `db push` quan trọng, có thể dump thủ công:

```powershell
npx supabase db dump --linked -f backup-$(Get-Date -Format yyyyMMdd).sql
```

## 3. Mapbox

1. Tạo tài khoản Mapbox, thêm thẻ thanh toán.
2. Account → Access tokens → Create a token, đặt tên `route-tracker-prod`. Token chỉ dùng cho Directions API ở **server**: tên biến là `MAPBOX_ACCESS_TOKEN`, **không bao giờ** đặt tiền tố `NEXT_PUBLIC_`. Hạn chế URL (URL restrictions) của Mapbox không áp dụng cho request từ server nên không cần cấu hình.
3. Đặt cảnh báo usage/billing trong tài khoản để tránh phát sinh phí ngoài ý muốn.
4. Kiểm tra token trên máy local: đặt `MAPBOX_ACCESS_TOKEN=<token>` vào `.env.local` rồi chạy:

```powershell
npm run smoke:mapbox
```

Kết quả mong đợi: in ra số tọa độ, số đoạn, km, giờ. Lỗi 401 = token sai; 429 = hết hạn mức.

- [ ] `npm run smoke:mapbox` chạy thành công

## 4. GĐ3 — Web Push (áp dụng khi merge `feat/web-push`)

Cho phép người thân bật thông báo (xuất phát, đến/rời điểm dừng, gần đến điểm cuối…) ngay trên trang `/t/<token>`.

1. Sinh khóa VAPID (chạy một lần, lưu cặp khóa an toàn):

```powershell
npx web-push generate-vapid-keys
```

2. Thêm biến môi trường:

| Biến | Giá trị |
| --- | --- |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY` | Public Key (bake vào bundle lúc build) |
| `VAPID_PRIVATE_KEY` | Private Key (chỉ server, bí mật) |
| `VAPID_SUBJECT` | `mailto:<email-lien-he>` (hoặc URL trang) |

3. **Không đặt `PUSH_PROVIDER` ở production.** Giá trị `fake` chỉ dành cho E2E và code sẽ ném lỗi nếu dùng ở production. Thiếu bộ ba VAPID thì server chỉ ghi log và bỏ qua thông báo, API vẫn chạy bình thường.
4. Chạy `npx supabase db push` để thêm migration `20261126030000_web_push` (bảng `push_subscriptions`, `trip_notifications`; RLS bật, không có policy — chỉ service role truy cập).
5. Điều kiện kỹ thuật theo code của nhánh:
   - Cần **HTTPS** (Vercel đã có). Service worker là `public/sw.js`, phục vụ ở `/sw.js` (middleware chỉ chạy cho `/` và `/trips/*`, không chặn); icon `public/icon-192.png`, `public/icon-512.png`; manifest động `/t/<token>/manifest.webmanifest`.
   - API đăng ký `POST/DELETE /api/t/<token>/push` chỉ nhận endpoint HTTPS thuộc `fcm.googleapis.com`, `updates.push.services.mozilla.com`, `*.push.apple.com`, `*.notify.windows.com` (chống SSRF). Mỗi chuyến tối đa 50 đăng ký. Không cần cấu hình thêm trên Vercel; nếu sau này đặt CSP/chặn egress thì phải cho phép các host này.
   - Khi chuyến kết thúc, các đăng ký của chuyến bị xóa.
6. **Lưu ý cho người dùng iPhone:** iOS (16.4 trở lên) chỉ gửi web push tới trang đã được **Thêm vào Màn hình chính** (Safari → Chia sẻ → Thêm vào MH chính), rồi phải mở từ biểu tượng đó để bật thông báo. Mở link trong Safari thường sẽ không nhận được thông báo. Android/Chrome và máy tính dùng được trực tiếp.

> Kiểm tra lại khi GĐ3 hoàn tất: nhánh `feat/web-push` đang phát triển, hãy đọc lại `.env.example`, `docs/superpowers/specs/2026-11-26-web-push-design.md` và danh sách migration sau khi merge để chắc chắn không có biến hay bước nào mới.

- [ ] (GĐ3) 3 biến VAPID đã đặt trên Vercel, migration web_push đã push, đã thử nhận thông báo trên Android và iPhone (đã thêm vào MH chính)

## 5. Vercel

1. Vercel → Add New → Project → Import repo GitHub private. Framework Next.js tự nhận diện; Build Command mặc định từ `package.json` (`next build --turbopack`), Install `npm install`. Node.js phiên bản **20 trở lên** (Project Settings → General → Node.js Version).
2. Project Settings → Git → **Production Branch = `master`**.
3. Region function: `vercel.json` khai báo region **trùng vùng với project Supabase** (hiện là `syd1` vì project production ở `ap-southeast-2` Sydney; nếu project ở Singapore thì dùng `sin1`).
4. Environment Variables, chọn môi trường **Production**:

| Biến | Giá trị / ghi chú |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | `https://<ref>.supabase.co` |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | legacy `anon` key |
| `SUPABASE_SERVICE_ROLE_KEY` | legacy `service_role` key — chỉ server, đánh dấu Sensitive |
| `MAPBOX_ACCESS_TOKEN` | token server-only ở mục 3 |
| `OWNER_EMAILS` | email owner, ngăn cách bằng dấu phẩy |
| `NEXT_PUBLIC_APP_URL` | `https://<domain-production>` — dùng tạo link chia sẻ; thiếu thì khởi động có `console.error` và link trỏ về `http://localhost:3000` |
| `NEXT_PUBLIC_AUTH_GOOGLE` | `1` để hiện nút đăng nhập Google, sau khi đã bật provider Google (mục 2.4). Bỏ trống thì chỉ có magic link |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` | chỉ khi có GĐ3 (mục 4) |
| `ROUTING_PROVIDER` | **KHÔNG đặt** ở production (đặt giá trị giả sẽ dùng nhà cung cấp routing giả) |
| `PUSH_PROVIDER`, `E2E_OWNER_EMAIL` | **KHÔNG đặt** ở production |

5. Môi trường **Preview**: magic link đăng nhập trên URL Preview sẽ không hoạt động vì email dùng Site URL (domain production). Preview chỉ dùng được cho trang người xem công khai và chỉ nên trỏ vào một **project Supabase staging riêng**. Khuyến nghị: tạo project Supabase staging, hoặc không đặt secret nào cho Preview (build Preview có thể thiếu biến — chấp nhận được).
6. Deploy lần đầu: Deploy. Vì `NEXT_PUBLIC_*` được **nhúng vào bundle lúc build**, đổi bất kỳ biến `NEXT_PUBLIC_*` nào cũng phải **Redeploy** (Deployments → ⋯ → Redeploy; không dùng build cache nếu có tùy chọn).

### Domain riêng

1. Project Settings → Domains → Add `<domain>`, làm theo DNS Vercel yêu cầu (A/CNAME).
2. Khi domain hoạt động HTTPS: cập nhật `NEXT_PUBLIC_APP_URL` trên Vercel, cập nhật **Site URL** và **Redirect URLs** trên Supabase (mục 2.4), rồi **Redeploy**.

### Kéo biến production về máy để kiểm tra

```powershell
npm i -g vercel; vercel login; vercel link
vercel env pull .env.production.local --environment=production
```

File `.env.production.local` được git bỏ qua (`.env*`); không commit, không gửi qua chat.

- [ ] Deploy thành công, mở `https://<domain>/login` thấy trang đăng nhập

## 6. Kiểm tra trước và sau deploy

### 6.1 Preflight tự động

```powershell
npm run preflight -- --env-file .env.production.local --app-url https://<domain>
```

Script (đang được xây dựng ở nhánh khác, kiểm tra lại khi có) kiểm tra: biến môi trường bắt buộc, loại khóa Supabase, đăng ký công khai đã tắt, schema/migration, quyền gọi RPC, RLS, tài khoản owner, Realtime broadcast, Mapbox và các endpoint của app. Thoát với mã khác 0 nếu có dòng ❌; sửa hết ❌ trước khi dùng thật.

### 6.2 Smoke test thủ công

- [ ] Vào `https://<domain>/login`, nhập email owner, nhận email, bấm link → trang "Xác nhận đăng nhập" → bấm "Đăng nhập" → vào trang chủ
- [ ] Tạo chuyến từ một link Google Maps (nhiều điểm), kiểm tra route và ETA hiện ra
- [ ] Bắt đầu chuyến, mở trang lái trên điện thoại, cấp quyền vị trí, thấy số điểm gửi lên
- [ ] Sao chép link chia sẻ, mở trên điện thoại khác (không đăng nhập): xe di chuyển, ETA cập nhật
- [ ] Kết thúc chuyến: người xem thấy tóm tắt; kiểm tra bảng `positions` của chuyến đã rỗng

## 7. Checklist thiết bị thật

Làm trên iPhone (Safari) và Android (Chrome), dùng bản deploy HTTPS:

- [ ] Mở link magic link trong trình duyệt thật. Nếu app email mở trình duyệt riêng, nhấn giữ link → Mở trong Safari (iPhone) / mở bằng Chrome (Android), nếu không phiên đăng nhập sẽ không giữ.
- [ ] Trang lái: cấp quyền vị trí; khi bị từ chối, hướng dẫn hiển thị đúng.
- [ ] Màn hình luôn bật trong lúc chạy (cảnh báo nếu không giữ được). Khóa màn hình trên iOS sẽ dừng GPS: để màn hình sáng, cắm sạc.
- [ ] Tắt mạng/bật chế độ máy bay: số "điểm chờ gửi" tăng; bật lại mạng thì gửi bù và về 0.
- [ ] Mở link chia sẻ trên máy khác: xe di chuyển, ETA cập nhật, kết thúc chuyến hiện tóm tắt.
- [ ] Tạo lại link chia sẻ: link cũ báo không còn hiệu lực.
- [ ] (GĐ2) Cảnh báo tốc độ: trên iOS âm thanh/giọng nói phải được mở khóa bằng một cú chạm của người dùng (nút bắt đầu); thử bấm rồi kiểm tra có tiếng khi quá tốc độ. Không có giọng tiếng Việt thì app phát tiếng bíp.
- [ ] (GĐ2) Thử không cần lái xe: mở `https://<domain>/trips/<id>/drive?sim=1` (cần đăng nhập owner). Chế độ mô phỏng không gửi vị trí, không đổi trạng thái chuyến; kéo thanh tốc độ, tua x5/x20, nhảy tới km để thử cảnh báo.
- [ ] (GĐ3) Bật thông báo trên trang người xem (iPhone: sau khi Thêm vào MH chính), chạy một chuyến thử và nhận được thông báo xuất phát/đến điểm.

## 8. Vận hành

### Xoay khóa (rotate)

| Khóa | Cách xoay | Cập nhật ở đâu |
| --- | --- | --- |
| Supabase `service_role`/`anon` | Dashboard Supabase tạo lại/đổi JWT secret (sẽ vô hiệu cả hai khóa legacy, cân nhắc kỹ) | Biến Vercel `SUPABASE_SERVICE_ROLE_KEY`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` rồi Redeploy |
| Mapbox | Tạo token mới, xóa token cũ | `MAPBOX_ACCESS_TOKEN` trên Vercel, Redeploy (chạy `npm run smoke:mapbox` trước) |
| VAPID (GĐ3) | Sinh cặp mới. Mọi đăng ký cũ sẽ không còn hợp lệ, người xem phải bật lại thông báo | 3 biến VAPID trên Vercel, Redeploy |
| Mật khẩu DB | Project Settings → Database | Chỉ dùng cho `db push`, không nằm trên Vercel |

### Project Supabase bị pause (gói Free)

Vào dashboard → Restore project, chờ vài phút; dữ liệu giữ nguyên. Làm trước mỗi chuyến nếu lâu không dùng. Nâng lên Pro để tránh.

### Giám sát

- Vercel → Logs (Runtime): tìm `broadcast thất bại` / `broadcast lỗi` (phát Realtime lỗi — người xem vẫn cập nhật nhờ polling 15 giây), `[env] Thiếu NEXT_PUBLIC_APP_URL`.
- Supabase → Logs (API, Auth, Realtime, Postgres) để xem lỗi đăng nhập, RLS, giới hạn.
- Mapbox → Statistics để theo dõi lượng Directions.

### Dữ liệu

Khi chuyến kết thúc, toàn bộ `positions` của chuyến bị xóa; `trips`, `stops` (giờ đến/đi) và `trip_progress` được giữ làm tóm tắt. (GĐ3) `push_subscriptions` của chuyến bị xóa khi kết thúc. Chưa có tác vụ tự dọn chuyến cũ; nếu DB đầy, xóa thủ công các chuyến cũ (xóa chuyến sẽ cascade các bảng liên quan).

## 9. Rollback

- **Ứng dụng:** Vercel → Deployments → chọn deployment tốt trước đó → ⋯ → **Promote to Production** (Instant Rollback). Biến môi trường dùng ở thời điểm đó vẫn là biến hiện tại của project.
- **Database:** migration chỉ đi tiến, không có down. Luôn sao lưu (mục 2.7) trước `db push`; viết migration mới để sửa lỗi thay vì sửa file cũ. Hãy giữ migration tương thích ngược với phiên bản app đang chạy (thêm bảng/cột trước, xóa sau).
- **Deploy cùng lúc app + migration:** push migration trước, rồi merge/deploy app. Nếu app mới lỗi, rollback app trên Vercel mà không cần đụng DB.

## 10. Sự cố thường gặp

| Triệu chứng | Nguyên nhân thường gặp | Cách xử lý |
| --- | --- | --- |
| Bấm magic link rồi bị đưa về `/login?error=link` | Site URL / Redirect URLs trên Supabase sai; template không đúng dạng `{{ .SiteURL }}/auth/confirm?token_hash=…&type=email`; link đã dùng hoặc hết hạn; email không thuộc `OWNER_EMAILS` (bị đăng xuất) | Kiểm tra mục 2.4 và `OWNER_EMAILS` trên Vercel; yêu cầu gửi link mới và chỉ bấm một lần |
| Bấm "Đăng nhập bằng Google" rồi về `/login?error=not-owner` | Gmail đã chọn chưa có user trên Supabase (đăng ký tự do đang tắt) hoặc không có trong `OWNER_EMAILS` | Tạo user owner bằng đúng Gmail đó (mục 2.6) và thêm vào `OWNER_EMAILS` |
| Google báo `redirect_uri_mismatch` | Authorized redirect URI trên Google Cloud khác Callback URL của Supabase | Dán đúng `https://<project-ref>.supabase.co/auth/v1/callback` |
| Về `/login?error=google` ngay sau khi chọn tài khoản | Chưa thêm `https://<domain>/auth/callback` vào Redirect URLs của Supabase, hoặc mở link callback ở trình duyệt khác với nơi bấm nút | Kiểm tra mục 2.4; bấm lại nút trên cùng trình duyệt |
| Không nhận được email đăng nhập | Dùng SMTP mặc định (giới hạn thấp), vượt rate limit, vào spam, domain gửi chưa xác minh, người dùng chưa được tạo (đăng ký đã tắt) | Cấu hình custom SMTP, nâng rate limit, kiểm tra spam, chạy `create-owner`, xem Supabase Auth logs |
| Người xem không cập nhật ngay | Realtime không cho kênh public, hoặc service role key sai/khóa kiểu mới (`broadcast thất bại 401/403` trong Vercel logs) | Sửa mục 2.2/2.5; trong lúc đó người xem vẫn cập nhật bằng polling 15 giây |
| Lỗi `Thiếu biến môi trường SUPABASE_SERVICE_ROLE_KEY` hoặc `MAPBOX_ACCESS_TOKEN` | Chưa đặt biến cho môi trường Production (hoặc đặt cho Preview nhầm) | Thêm biến, Redeploy |
| Link chia sẻ trỏ về `localhost:3000` | Thiếu/sai `NEXT_PUBLIC_APP_URL` hoặc chưa redeploy sau khi đổi | Đặt biến rồi Redeploy |
| Mapbox lỗi 401 | Token sai/bị xóa/bị hạn chế | Tạo token mới (mục 3), cập nhật biến |
| Mapbox lỗi 429 | Vượt hạn mức hoặc gọi quá nhanh | Xem Mapbox usage, nâng hạn mức/thử lại sau |
| Lỗi liên quan `ROUTING_PROVIDER=fake` ở production | Biến `ROUTING_PROVIDER` bị đặt trên Vercel | Xóa biến, Redeploy |
| Trang lái báo "đang mở ở tab khác" | Trang lái của chuyến đã mở ở một tab khác trong cùng trình duyệt (chỉ một tab được giữ khóa gửi vị trí) | Đóng tab còn lại rồi tải lại trang |
| Khóa màn hình iPhone thì dừng gửi GPS | Safari dừng định vị khi màn hình khóa / tab ở nền | Giữ màn hình sáng, cắm sạc, để trang lái ở tiền cảnh; điểm tạm chờ trong hàng đợi sẽ được gửi bù khi mở lại |
| Project Supabase "paused" / mọi API lỗi | Gói Free không hoạt động ~7 ngày | Restore trong dashboard (mục 8) |
| (GĐ3) iPhone không nhận thông báo | Chưa Thêm vào MH chính / iOS dưới 16.4 / chưa cấp quyền | Làm theo mục 4 bước 6 |
