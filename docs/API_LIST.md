# Danh sách API trong dự án

Tài liệu này được tổng hợp từ các file route trong dự án tại thời điểm quét:

- `Backend/server.js`
- `Backend/src/modules/**/*.routes.js`
- `voice/backend/backendRoutes.js`
- Đối chiếu thêm với `Frontend/src/api/*` và `Frontend/src/services/*`

Base URL backend chính: `http://localhost:3000`

## Ghi chú xác thực

- Các API có ghi `Public` không cần token.
- Các API có ghi role yêu cầu header `Authorization: Bearer <token>`.
- Role dùng trong route: `admin`, `manager`, `member`.
- `GET /uploads/*` và `GET /api/media/:id` trả file, không phải JSON. Quyền xem: `docs/PHAN_QUYEN.md`, mục "Quyền xem ảnh và tệp".

## Backend chung

| Method | Endpoint | Quyền | Mô tả ngắn |
|---|---|---|---|
| GET | `/api/health` | Public | Kiểm tra backend đang chạy |
| POST | `/api/upload` | Đăng nhập | Upload ảnh/media bài viết vào database. Quá cỡ: 413, `code: FILE_TOO_LARGE`, `limit_bytes` |
| POST | `/api/upload-memory-media` | Đăng nhập | Upload media kỷ niệm gia đình: ảnh, video, audio |
| GET | `/uploads/*` | Token ảnh (`?token=`) hoặc `Authorization` | File cũ trong `Backend/uploads`; không có quyền thì trả 404 |

## Auth

Prefix: `/api/auth`

| Method | Endpoint | Quyền | Mô tả ngắn |
|---|---|---|---|
| POST | `/api/auth/register` | Public | Đăng ký tài khoản member |
| POST | `/api/auth/login` | Public | Đăng nhập |
| POST | `/api/auth/forgot-password` | Public | Gửi mã đặt lại mật khẩu |
| POST | `/api/auth/reset-password` | Public | Đặt lại mật khẩu bằng mã |
| POST | `/api/auth/register-clan` | Public | Đăng ký dòng họ |
| POST | `/api/auth/register-clan-manager` | Public | Đăng ký dòng họ kèm tài khoản manager |

## Media

Prefix: `/api/media`

| Method | Endpoint | Quyền | Mô tả ngắn |
|---|---|---|---|
| GET | `/api/media/limits` | Public | Giới hạn dung lượng mỗi loại tệp (byte): `avatar`, `image`, `audio`, `video`, `file`, `voice`, `spreadsheet` |
| GET | `/api/media/:id` | Token ảnh (`?token=`) hoặc `Authorization`; ảnh trang chủ đã đăng thì công khai | File trong bảng `media_files`; không có quyền thì trả 404. Nhận `Range` một đoạn (206; ngoài tệp trả 416), `If-Range`, `ETag` |

## Calendar

Prefix: `/api/calendar`

| Method | Endpoint | Quyền | Mô tả ngắn |
|---|---|---|---|
| GET | `/api/calendar/events` | admin, manager, member | Danh sách sự kiện lịch |
| POST | `/api/calendar/events` | admin, manager, member | Tạo sự kiện lịch |
| PUT | `/api/calendar/events/:id` | admin, manager, member | Cập nhật sự kiện lịch |
| DELETE | `/api/calendar/events/:id` | admin, manager, member | Xóa sự kiện lịch |

Sự kiện lịch có thêm `person_id` (gắn với người trên cây, có thể null) và `repeat_yearly` (boolean, lặp hằng năm: giỗ, sinh nhật). Cần migrate cột `calendar_events.person_id`, `calendar_events.repeat_yearly`.
| POST | `/api/calendar/reminders/run` | admin, manager | Chạy xử lý reminder đến hạn (manager: chỉ dòng họ của mình; admin: toàn hệ thống) |

## Billing

Prefix: `/api/billing`

| Method | Endpoint | Quyền | Mô tả ngắn |
|---|---|---|---|
| GET | `/api/billing/plans` | Đăng nhập | Lấy danh sách gói |
| GET | `/api/billing/clans/:clanId` | admin, manager | Lấy thông tin billing của dòng họ |
| GET | `/api/billing/clans/:clanId/payments` | admin, manager | Lịch sử thanh toán của dòng họ |
| PATCH | `/api/billing/admin/clans/:clanId/manual-upgrade` | admin | Nâng cấp gói thủ công. Đã ghi xong mà đọc lại gói lỗi thì vẫn 200, `billing` là `null` |

## Payments

Prefix: `/api/payments`

| Method | Endpoint | Quyền | Mô tả ngắn |
|---|---|---|---|
| POST | `/api/payments/sepay/create` | manager, admin | Tạo thanh toán SePay |
| POST | `/api/payments/sepay/webhook` | Public/webhook | Nhận webhook SePay (cần khóa bí mật). Chỉ `transferType` = `in` được xác nhận; `out` trả 200 và bỏ qua, giá trị khác trả 400 |
| GET | `/api/payments/status/:orderCode` | manager, admin | Kiểm tra trạng thái thanh toán |
| PATCH | `/api/payments/:paymentId/cancel` | manager, admin | Hủy giao dịch đang chờ |

## Chatbot

Prefix: `/api/chatbot` (role admin, manager, member; có rate limit)

| Method | Endpoint | Mô tả ngắn |
|---|---|---|
| POST | `/api/chatbot/ask` (alias `/message`) | Hỏi chatbot. Response thêm `messageId` (id tin trả lời đã lưu, null nếu lưu lỗi), `personIds` (mọi id người được nhắc, người trọng tâm đứng đầu; `[]` nếu không có), `relationshipPath` (câu hỏi quan hệ; `[]` khi không có đường duy nhất) |
| GET | `/api/chatbot/history` | Lịch sử chat; mỗi tin trả lời có `feedbackRating` (1, -1 hoặc null) |
| DELETE | `/api/chatbot/history?clanId=` | Xóa lịch sử chat (ẩn mềm bằng `hidden_at`); bắt buộc `clanId` |
| POST | `/api/chatbot/messages/:id/feedback` | Đánh giá tin trả lời, body `{ rating: 1 \| -1, comment? }` |
| GET | `/api/chatbot/suggestions` | Gợi ý câu hỏi; mỗi gợi ý có `text`, `intent_hint`, và `hint` (vd "còn 5 ngày") cho gợi ý giỗ/sinh nhật sắp tới |

## Phân trang và lỗi validation

- Phân trang keyset cho `GET /api/member/notifications`, `GET /api/member/memories`, `GET /api/manager/events`, `GET /api/member/events`: query `limit`, `before_id`; response thêm `has_more`, `next_before_id`. Riêng manager/member events chỉ phân trang khi client gửi `limit` hoặc `before_id`, không gửi thì trả tất cả như cũ. Thông báo vẫn trả `unread_count`. `GET /api/manager/events` trang đầu (không có `before_id`) trả thêm `counts: { total, ongoing, ended }` cho cả dòng họ.
- Route ghi có validate đầu vào (`Backend/src/shared/validation/`). Dữ liệu sai trả 400:

```json
{ "success": false, "message": "<lỗi đầu tiên>", "errors": [{ "field": "email", "message": "..." }] }
```

- `unread_count` của `GET /api/member/notifications` là tổng số chưa đọc của tài khoản, không phải của trang đang trả.

## Dòng họ đích, giới hạn gói và mã lỗi liên quan

- Admin gọi `PUT /clan-info`, `POST /people`, tạo gia đình, tính lại đời, đổi chính sách gia phả mà không gửi `clan_id`: 400 "Vui lòng chọn dòng họ (thiếu clan_id)".
- Lỗi nghiệp vụ trả thêm `code`:

| `code` | HTTP | Khi nào |
|---|---|---|
| `PERSON_LIMIT_REACHED`, `ACCOUNT_LIMIT_REACHED`, `NO_SUBSCRIPTION` | 403 | Thêm người, duyệt, nhận lời mời, hoàn thiện hồ sơ, chuyển sang họ đã đầy hoặc chưa có gói |
| `PERSON_LIMIT_REACHED`, `NO_SUBSCRIPTION` | 409 | Bước ghi GEDCOM (chỉ đếm người tạo mới, không đếm người gộp) |
| `CLAN_MOVE_WITH_RELATIONS` | 400 | Vừa đổi dòng họ vừa đặt quan hệ trong một yêu cầu |
| `ACCOUNT_IN_OTHER_CLAN` | 409 | Lời mời dành cho tài khoản đang chờ hoặc bị từ chối ở họ khác |

- Xem trước GEDCOM trả thêm `plan_limit { ok, code, incoming, over_by, plan_name, person_limit, current_people }`; vượt gói thì cảnh báo đầu tiên có `code: "PLAN_LIMIT"`.
- Thông báo `approval_result` (socket `new_notification` và danh sách thông báo) có `id`, `link_url`, `is_read`, `created_at`; bỏ `createdAt`.

## AI qua Backend

Prefix: `/api/ai`

| Method | Endpoint | Quyền | Mô tả ngắn |
|---|---|---|---|
| POST | `/api/ai/event-form/generate` | admin, manager | Gọi Groq (qua backend) để sinh form sự kiện và danh sách task |
| POST | `/api/ai/fund-summary/generate` | admin, manager, member (như xem thống kê quỹ), `aiRateLimit` | Body `{period: month/quarter/year (bắt buộc), from?, to? (YYYY-MM-DD, phải đi cùng nhau, ≤ 3660 ngày), clan_id? (chỉ admin)}`. Server tự tính số liệu khoản đã duyệt trong kỳ (kỳ hiện tại nếu không có from/to): tổng thu/chi, chênh lệch, số dư đầu/cuối kỳ, số người đóng góp, top hạng mục chi/nguồn thu, số giao dịch lớn (≥ 10% tổng kỳ và ≥ 1.000.000 đ); không đưa tên người vào prompt. Trả `{success, clan_id, period, from, to, numbers, summary, unverified[], ai}` (`unverified` = số trong lời tóm tắt không có trong số liệu; `ai:false` khi kỳ không có giao dịch nên không gọi AI); 400 kỳ/khoảng ngày sai, 403 xem quỹ dòng họ khác, 503 `AI_UNAVAILABLE` khi thiếu GROQ_API_KEY/AI lỗi. Không ghi DB |
| POST | `/api/ai/person/:id/biography-draft` | admin, manager, member (quyền sửa hồ sơ người đó), `aiRateLimit` | Body `{purpose?: biography/memorial, tone?: formal/warm, length?: short/medium, language?: vi/en}`. Server tự đọc dữ kiện trên cây, trả bản nháp (có bản mẫu dự phòng khi AI lỗi); memorial chỉ cho người đã mất. Không ghi DB |
| POST | `/api/ai/post-draft/generate` | admin, manager, member (như quyền đăng bài) | Body `{idea?≤1000, event_id?, kind?: meeting/anniversary/celebration/general, tone?: formal/friendly}` (cần `idea` hoặc `event_id`). `event_id` = id lịch số, `birthday-/death-<người>-<năm>` hoặc `manager-event-<id>-<ngày>`; server tự đọc dữ kiện trong dòng họ của người dùng (404 nếu không thấy/không được xem). Trả bản nháp `{success, draft:true, title, content, facts_used[], unverified[], options}` (`unverified` = ngày/giờ AI thêm mà đầu vào không có); 503 `AI_UNAVAILABLE` khi thiếu GROQ_API_KEY/AI lỗi. Không ghi DB |

## Admin

Prefix: `/api/admin`

| Method | Endpoint | Quyền | Mô tả ngắn |
|---|---|---|---|
| GET | `/api/admin/clans` | admin | Danh sách dòng họ |
| POST | `/api/admin/clans` | admin | Tạo dòng họ |
| PUT | `/api/admin/clans/:clanId` | admin | Cập nhật dòng họ |
| DELETE | `/api/admin/clans/:clanId` | admin | Xóa dòng họ |
| GET | `/api/admin/clans/:clanId/tree` | admin | Lấy cây gia phả của dòng họ |
| GET | `/api/admin/clans/:clanId/tasks` | admin | Lấy task theo dòng họ |
| GET | `/api/admin/accounts` | admin | Danh sách tài khoản |
| POST | `/api/admin/accounts` | admin | Tạo tài khoản |
| PUT | `/api/admin/accounts/:id` | admin | Cập nhật quyền/trạng thái tài khoản |
| DELETE | `/api/admin/accounts/:id` | admin | Xóa tài khoản |
| POST | `/api/admin/managers` | admin | Tạo tài khoản manager |
| GET | `/api/admin/members` | admin | Danh sách thành viên |
| PUT | `/api/admin/members/:id` | admin | Cập nhật thành viên |
| DELETE | `/api/admin/members/:id` | admin | Xóa thành viên |
| GET | `/api/admin/settings` | admin | Lấy cấu hình hệ thống |
| POST | `/api/admin/settings` | admin | Cập nhật cấu hình hệ thống |
| GET | `/api/admin/events` | admin | Danh sách sự kiện |
| POST | `/api/admin/events` | admin | Tạo sự kiện |
| PUT | `/api/admin/events/:id` | admin | Cập nhật sự kiện |
| DELETE | `/api/admin/events/:id` | admin | Xóa sự kiện |
| GET | `/api/admin/gallery` | admin | Danh sách thư viện |
| DELETE | `/api/admin/gallery/:id` | admin | Xóa item thư viện |
| GET | `/api/admin/dashboard-stats` | admin | Thống kê dashboard admin |
| GET | `/api/admin/diagnostics/client-address` | admin | Địa chỉ máy chủ nhận được của người gọi: `{ ip, rateLimitKey, forwardedFor, forwardedHops, trustProxy }`; dùng để chỉnh `TRUST_PROXY` |
| GET | `/api/admin/posts/clan/:clanId` | admin | Lấy bài viết theo dòng họ |
| PATCH | `/api/admin/posts/:postId/status` | admin | Cập nhật trạng thái bài viết |
| DELETE | `/api/admin/posts/:postId` | admin | Xóa bài viết |

## Trang chủ do admin quản lý

Nội dung trang chủ công khai (hero, giới thiệu, tính năng, số liệu, tin tức, hướng dẫn). Chưa có dữ liệu hoặc chưa migrate `2026_10_30_site_content.sql` thì `content` là `null` và giao diện dùng nội dung i18n mặc định. Chỉ lưu văn bản thuần; link/ảnh chỉ nhận `http(s)://` hoặc đường dẫn bắt đầu bằng `/`.

| Method | Endpoint | Quyền | Mô tả ngắn |
|---|---|---|---|
| GET | `/api/public/landing?lang=vi|en` | Public | `{ success, lang, content }`; `content` = `{ sections: { <key>: { visible, tag, title, body, quote, image_url, items_custom, items[] } }, order[] }` hoặc `null`. Cache bộ nhớ 60s, xóa khi admin ghi |
| GET | `/api/public/landing/news/:id?lang=vi|en` | Public | Chi tiết một bài tin: `{ success, lang, item: { id, title, body, meta, image_url, link_url, content, ... } }`; 404 nếu bài/mục Tin tức bị ẩn, chưa tùy chỉnh hoặc không tồn tại. Danh sách công khai chỉ có `has_content`, không kèm nội dung dài |
| GET | `/api/admin/landing` | admin | Toàn bộ mục + mục con (kể cả ẩn), đủ vi/en; `tableMissing: true` nếu chưa migrate |
| PUT | `/api/admin/landing/sections/:key` | admin | Cập nhật mục (`hero|about|features|stats|news|guide` và đợt 12: `demo|benefits|benefits_why|news_latest|news_categories|news_subscribe|guide_videos|faq|footer|footer_contact|footer_links|footer_social`): tag/title/body/quote_vi/en, image_url, is_visible, sort_order; tự tạo dòng mục nếu chưa có |
| PUT | `/api/admin/landing/sections/order` | admin | Sắp xếp các mục, body `{ keys: [] }` |
| DELETE | `/api/admin/landing/sections/:key` | admin | Khôi phục mặc định: xóa mục và mọi mục con |
| POST | `/api/admin/landing/sections/:key/items` | admin | Thêm mục con (title/body/meta/link_label_vi/en, image_url, link_url, icon, is_visible) |
| PUT | `/api/admin/landing/sections/:key/items/order` | admin | Sắp xếp mục con, body `{ ids: [] }` |
| PUT | `/api/admin/landing/items/:id` | admin | Sửa mục con |
| DELETE | `/api/admin/landing/items/:id` | admin | Xóa mục con |
| POST | `/api/admin/landing/seed` | admin | "Lấy nội dung hiện tại": body `{ sections: [{ section_key, ..., items: [] }], overwrite? }`; chỉ tạo mục chưa có (trừ khi `overwrite`) |

Đợt 12: mục con tin tức có thêm `content_vi/content_en` (văn bản thuần, tối đa 20000 ký tự, cần migration `2026_10_30_site_content_more.sql`; chưa migrate thì ghi nội dung dài trả 503). Quy tắc riêng: `guide_videos.link_url` chỉ nhận https YouTube/Vimeo hoặc tệp `.mp4`; `footer_social` chỉ nhận `link_url` https và `icon` trong `facebook|youtube|tiktok|zalo|instagram|x|linkedin|telegram|other`; `footer_contact.icon` chỉ `location_on|call|mail`; `content_*` chỉ cho mục `news`. Vi phạm trả 400.

## Manager

Prefix: `/api/manager`

| Method | Endpoint | Quyền | Mô tả ngắn |
|---|---|---|---|
| GET | `/api/manager/stats` | admin, manager | Thống kê manager |
| GET | `/api/manager/tree` | admin, manager | Lấy cây gia phả |
| GET | `/api/manager/clan-info` | admin, manager | Lấy thông tin dòng họ |
| PUT | `/api/manager/clan-info` | admin, manager | Cập nhật thông tin dòng họ. Admin phải gửi `clan_id` (body hoặc query), thiếu thì 400 |
| GET | `/api/manager/members` | admin, manager | Danh sách thành viên |
| POST | `/api/manager/members` | admin, manager | Tạo thành viên |
| GET | `/api/manager/members/:id/relations` | admin, manager | Lấy quan hệ của thành viên |
| PUT | `/api/manager/members/:id/relations` | admin, manager | Cập nhật quan hệ của thành viên |
| GET | `/api/manager/members/:id` | admin, manager | Chi tiết thành viên |
| PUT | `/api/manager/members/:id` | admin, manager | Cập nhật thành viên |
| POST | `/api/manager/members/:id/archive` | admin, manager | Lưu trữ thành viên |
| GET | `/api/manager/members-archive` | admin, manager | Danh sách thành viên đã lưu trữ |
| POST | `/api/manager/members-archive/:id/restore` | admin, manager | Khôi phục thành viên đã lưu trữ |
| DELETE | `/api/manager/members-archive/:id` | admin, manager | Xóa vĩnh viễn bản lưu trữ |
| GET | `/api/manager/tree-edit-keys` | admin, manager | Danh sách temporary edit key |
| POST | `/api/manager/tree-edit-keys` | admin, manager | Tạo temporary edit key |
| GET | `/api/manager/pending` | admin, manager | Danh sách user chờ duyệt |
| POST | `/api/manager/approve/:id` | admin, manager | Duyệt user |
| POST | `/api/manager/reject/:id` | admin, manager | Từ chối user |
| GET | `/api/manager/pending-posts` | admin, manager | Bài viết chờ duyệt |
| POST | `/api/manager/approve-post/:id` | admin, manager | Duyệt bài viết |
| POST | `/api/manager/reject-post/:id` | admin, manager | Từ chối bài viết |
| GET | `/api/manager/pending-profiles` | admin, manager | Hồ sơ chờ duyệt |
| POST | `/api/manager/approve-profile/:id` | admin, manager | Duyệt cập nhật hồ sơ |
| POST | `/api/manager/reject-profile/:id` | admin, manager | Từ chối cập nhật hồ sơ |
| GET | `/api/manager/pending-memories` | admin, manager | Kỷ niệm chờ duyệt |
| POST | `/api/manager/approve-memory/:id` | admin, manager | Duyệt kỷ niệm |
| POST | `/api/manager/reject-memory/:id` | admin, manager | Từ chối kỷ niệm |
| GET | `/api/manager/media` | admin, manager | Quản lý thư viện/media |
| GET | `/api/manager/events` | admin, manager | Danh sách sự kiện manager |
| POST | `/api/manager/events` | admin, manager | Tạo sự kiện manager |
| PUT | `/api/manager/events/:id` | admin, manager | Cập nhật sự kiện manager |
| DELETE | `/api/manager/events/:id` | admin, manager | Xóa sự kiện manager |
| POST | `/api/manager/events/:eventId/tasks` | admin, manager | Tạo task cho sự kiện |
| POST | `/api/manager/assign-task` | admin, manager | Giao task |
| POST | `/api/manager/tasks/bulk-assign` | admin, manager | Giao nhiều task |
| GET | `/api/manager/tasks` | admin, manager | Danh sách task đã giao |
| PATCH | `/api/manager/tasks/:id/complete` | admin, manager | Đánh dấu task hoàn thành |
| GET | `/api/manager/clans/:clanId/family-tree` | admin, manager | Lấy cây gia phả theo dòng họ |
| PATCH | `/api/manager/clans/:clanId/family-tree/layout` | admin, manager | Lưu layout cây gia phả theo dòng họ |
| GET | `/api/manager/tree/duplicates` | admin, manager (dòng họ của mình; admin thêm `clan_id`) | Gợi ý cặp người có thể trùng lặp (chỉ đọc), query `limit` (≤100), `offset`. Trả `{success, clan_id, total, limit, offset, pairs:[{key, score, confidence: high/medium/low, reasons:[{code,points}], a, b}]}`; không có API tự gộp |
| GET | `/api/manager/tree/export.gedcom` | admin, manager (dòng họ của mình; admin thêm `clan_id`) | Tải file GEDCOM 5.5.1 UTF-8 (`Content-Disposition: attachment`, CRLF): INDI (NAME `Tên /Họ/`, SEX, BIRT/DEAT theo `*_date_precision`, PLAC = quê quán, NOTE = tiểu sử), FAM (HUSB/WIFE/CHIL, MARR), gồm cả quan hệ `visibility=managers`; không có SĐT/email/địa chỉ. Chưa hỗ trợ nhập |
| POST | `/api/manager/tree/duplicates/dismiss` | admin, manager | Body `{person_a_id, person_b_id}`: lưu "không trùng" (bảng `genealogy_duplicate_dismissals`, tự tạo nếu thiếu) |
| POST | `/api/manager/people` | admin, manager, member | Tạo người trong gia phả |
| POST | `/api/manager/people/create` | admin, manager, member | Alias tạo người trong gia phả |
| PATCH | `/api/manager/people/link` | admin, manager, member | Liên kết quan hệ |
| PATCH | `/api/manager/people/layout` | admin, manager, member | Lưu layout cây gia phả |
| PATCH | `/api/manager/people/:id/position` | admin, manager, member | Cập nhật vị trí node |
| PATCH | `/api/manager/people/:id` | admin, manager, member | Cập nhật người trong gia phả |
| DELETE | `/api/manager/people/:id` | admin, manager, member | Xóa người trong gia phả |
| POST | `/api/manager/families` | admin, manager, member | Tạo family |
| PATCH | `/api/manager/families/:familyId` | admin, manager, member | Cập nhật family |
| POST | `/api/manager/families/:familyId/children` | admin, manager, member | Thêm con vào family |
| GET | `/api/manager/fund/overview` | admin, manager | Tổng quan quỹ |
| GET | `/api/manager/fund/campaigns` | admin, manager | Danh sách chiến dịch quỹ |
| POST | `/api/manager/fund/campaigns` | admin, manager | Tạo chiến dịch quỹ |
| GET | `/api/manager/fund/campaigns/:id` | admin, manager | Chi tiết chiến dịch quỹ |
| PATCH | `/api/manager/fund/campaigns/:id` | admin, manager | Cập nhật chiến dịch quỹ; không có trong dòng họ thì 404 |
| GET | `/api/manager/fund/transactions` | admin, manager | Lịch sử giao dịch quỹ |
| GET | `/api/manager/fund/export` | admin, manager | Export Excel quỹ |
| POST | `/api/manager/fund/import` | admin, manager | Import Excel quỹ |
| POST | `/api/manager/fund/approve` | admin, manager | Duyệt hoặc từ chối khoản đóng góp đang chờ; khoản đã xử lý trả 404 |
| GET | `/api/manager/fund/stats` | admin, manager | Thống kê quỹ |
| POST | `/api/manager/fund/income` | admin, manager | Thêm khoản thu |
| POST | `/api/manager/fund/expense` | admin, manager | Thêm khoản chi |

## Member

Prefix: `/api/member`

| Method | Endpoint | Quyền | Mô tả ngắn |
|---|---|---|---|
| GET | `/api/member/dashboard` | admin, manager, member | Dashboard member |
| GET | `/api/member/clan-stats` | admin, manager, member | Thống kê dòng họ, chỉ số liệu gộp (admin chọn `?clan_id=`; thành viên không tính người bị ẩn qua quan hệ nhạy cảm) |
| GET | `/api/member/notifications` | admin, manager, member | Danh sách thông báo |
| PATCH | `/api/member/notifications/read-all` | admin, manager, member | Đánh dấu tất cả thông báo đã đọc |
| PATCH | `/api/member/notifications/:id/read` | admin, manager, member | Đánh dấu một thông báo đã đọc |
| PUT | `/api/member/profile` | admin, manager, member | Cập nhật hồ sơ cá nhân |
| PUT | `/api/member/password` | admin, manager, member | Đổi mật khẩu |
| POST | `/api/member/tree-edit-session` | admin, manager, member | Xác thực temporary tree edit key |
| GET | `/api/member/chat` | admin, manager, member | Lấy lịch sử chat |
| POST | `/api/member/chat` | admin, manager, member | Gửi tin chat |
| POST | `/api/member/reminders` | manager, member | Tạo nhắc việc |
| GET | `/api/member/tasks` | member | Danh sách task được giao |
| GET | `/api/member/events` | member | Danh sách sự kiện được giao/tham gia |
| PATCH | `/api/member/tasks/:id/status` | member | Cập nhật trạng thái task |
| POST | `/api/member/content/profile` | admin, manager, member | Đề xuất cập nhật hồ sơ |
| POST | `/api/member/content/post` | admin, manager, member | Gửi tư liệu/bài viết |
| GET | `/api/member/posts/general` | admin, manager, member | Danh sách bài viết chung |
| GET | `/api/member/posts/:id/comments` | admin, manager, member | Bình luận của bài viết |
| POST | `/api/member/posts/:id/comments` | admin, manager, member | Thêm bình luận |
| POST | `/api/member/posts/:id/like` | admin, manager, member | Like/unlike bài viết |
| GET | `/api/member/submissions` | admin, manager, member | Danh sách đóng góp của tôi |
| GET | `/api/member/memories` | admin, manager, member | Danh sách kỷ niệm gia đình |
| GET | `/api/member/memories/reader-options` | admin, manager, member | Danh sách người có thể đọc kỷ niệm |
| POST | `/api/member/memories` | admin, manager, member | Tạo kỷ niệm gia đình |
| GET | `/api/member/fund/campaigns` | admin, manager, member | Danh sách chiến dịch quỹ |
| GET | `/api/member/fund/transactions` | admin, manager, member | Lịch sử giao dịch quỹ |
| GET | `/api/member/fund/campaigns/:id` | admin, manager, member | Chi tiết chiến dịch quỹ |
| POST | `/api/member/fund/report-payment` | admin, manager, member | Báo đã thanh toán/đóng góp |
| GET | `/api/member/fund/stats` | admin, manager, member | Thống kê quỹ |
| POST | `/api/member/fund/income` | admin, manager, member | Thêm khoản thu |
| POST | `/api/member/fund/expense` | admin, manager, member | Thêm khoản chi |

## Genealogy API cấp root

Các route này được khai báo trực tiếp trong `Backend/server.js` ngoài prefix `/api/manager`. Một số endpoint có chức năng trùng với route trong `/api/manager`.

| Method | Endpoint | Quyền | Mô tả ngắn |
|---|---|---|---|
| GET | `/api/clans/:clanId/family-tree` | admin, manager | Lấy cây gia phả theo dòng họ |
| PATCH | `/api/clans/:clanId/family-tree/layout` | admin, manager | Lưu layout cây gia phả theo dòng họ |
| POST | `/api/people` | admin, manager, member | Tạo người trong gia phả |
| PATCH | `/api/people/layout` | admin, manager, member | Lưu layout cây gia phả |
| PATCH | `/api/people/link` | admin, manager, member | Liên kết quan hệ |
| PATCH | `/api/people/:id/position` | admin, manager, member | Cập nhật vị trí người trong cây |
| PATCH | `/api/people/:id` | admin, manager, member | Cập nhật người trong cây |
| DELETE | `/api/people/:id` | admin, manager, member | Xóa người trong cây |
| POST | `/api/families` | admin, manager, member | Tạo family |
| POST | `/api/families/:familyId/children` | admin, manager, member | Thêm con vào family |

## Voice

Prefix: `/api/voice`

Tất cả route trong nhóm này yêu cầu đăng nhập với role `admin`, `manager` hoặc `member`. Riêng `GET /recordings/:id/audio` có thể truyền token qua query `?token=...` nếu không có header Authorization.

| Method | Endpoint | Quyền | Mô tả ngắn |
|---|---|---|---|
| POST | `/api/voice/recordings` | admin, manager, member | Upload bản ghi âm |
| GET | `/api/voice/recordings` | admin, manager, member | Danh sách bản ghi âm |
| GET | `/api/voice/recordings/recipient-options` | admin, manager, member | Danh sách người nhận có thể gửi voice |
| GET | `/api/voice/recordings/:id` | admin, manager, member | Chi tiết bản ghi âm |
| POST | `/api/voice/recordings/:id/send` | admin, manager, member | Gửi bản ghi âm/transcript cho người nhận |
| GET | `/api/voice/recordings/:id/audio` | admin, manager, member | Stream file audio |
| POST | `/api/voice/recording-recipients/process-due` | admin, manager | Xử lý lịch gửi voice đến hạn |
| PATCH | `/api/voice/recordings/:id/transcript` | admin, manager, member | Sửa transcript |
| POST | `/api/voice/recordings/:id/retry` | admin, manager, member | Đưa bản ghi âm về hàng đợi xử lý lại |

## Realtime Socket.IO

Socket server chạy cùng backend chính.

Yêu cầu JWT qua `socket.handshake.auth.token` hoặc header `Authorization: Bearer <token>`.

### Client gửi lên server

| Event | Mô tả ngắn |
|---|---|
| `register_user` | Join room theo account/clan hiện tại |
| `family_tree_join` | Join room realtime cây gia phả |
| `person_editing_start` | Báo bắt đầu sửa một người trong cây; chỉ nhận từ quản lý hoặc thành viên có khóa sửa còn hạn bao gồm người đó |
| `person_editing_stop` | Báo dừng sửa một người trong cây |
| `send_task` | Gửi thông báo task mới tới user nhận |

### Server phát xuống client

| Event | Mô tả ngắn |
|---|---|
| `new_notification` | Thông báo realtime |
| `notification` | Thông báo realtime dạng cũ ở một số service |
| `task_assigned` | Task mới được giao |
| `task_status_updated` | Trạng thái task thay đổi |
| `tree_updated` | Cây gia phả thay đổi |
| `family_tree_online_users` | Danh sách người online trong cây gia phả. Thành viên thường: không có người bị ẩn trên cây, `account_id` chỉ có ở dòng của chính mình |
| `family_tree_editing_users` | Danh sách người đang sửa cây gia phả, lọc như trên |
| `post_feed_updated` | Feed bài viết thay đổi |
| `calendar_updated` | Lịch/sự kiện thay đổi |

## Endpoint frontend đang gọi nhưng chưa thấy route backend tương ứng

Các endpoint dưới đây xuất hiện trong frontend service nhưng không thấy route tương ứng trong các file route backend đã quét. Cần kiểm tra lại trước khi dùng.

| Method | Endpoint | Nơi gọi |
|---|---|---|
| GET | `/api/member/fund/overview` | `Frontend/src/api/memberService.js` |
| POST | `/api/member/fund/contribute` | `Frontend/src/api/memberService.js` |
