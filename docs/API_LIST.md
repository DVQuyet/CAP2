# Danh sách API trong dự án
Đối chiếu với mã: mục Calendar, Auth, Lời mời, Admin (việc tự động 46).

Đối chiếu với mã ngày 26/12/2026 ở commit `a4d4f82`: 227 route. Nguồn:

- `Backend/server.js`
- `Backend/src/modules/**/*.routes.js`
- `voice/backend/backendRoutes.js`
- Đối chiếu thêm với `Frontend/src/api/*` và `Frontend/src/services/*`

Base URL backend chính: `http://localhost:3000`

## Ghi chú xác thực

- Các API có ghi `Public` không cần token.
- Các API có ghi role yêu cầu header `Authorization: Bearer <token>`.
- Role dùng trong route: `admin`, `manager`, `member`.
- Cột "Quyền" là cổng vai trò của route. Nhiều API còn kiểm thêm dòng họ, chủ nội dung hoặc khóa sửa cây. Xem `docs/PHAN_QUYEN.md`.
- `GET /uploads/*` và `GET /api/media/:id` trả file, không phải JSON. Quyền xem: `docs/PHAN_QUYEN.md`, mục "Quyền xem ảnh và tệp".
- Token ảnh (`GET /api/auth/media-token`) chỉ mở được ảnh và ghi âm, không gọi được API khác.

### Mã lỗi khi xác thực

| HTTP | `code` | Khi nào |
|---|---|---|
| 401 | `NO_TOKEN` | Không gửi token |
| 403 | `TOKEN_INVALID` | Token sai hoặc hết hạn |
| 401 | `TOKEN_INVALID` | Mật khẩu đã đổi sau khi cấp token, hoặc dùng token ảnh để gọi API |
| 401 | `ACCOUNT_NOT_FOUND` | Tài khoản không còn |
| 403 | `ACCOUNT_PENDING` | Tài khoản đang chờ duyệt |
| 403 | `ACCOUNT_DISABLED` | Tài khoản bị khóa, bị từ chối hoặc đã lưu trữ |
| 403 | `MEDIA_FORBIDDEN` | Gửi id hoặc đường dẫn của tệp mà mình không được xem (mọi route ghi) |
| 503 | – | Không đọc được DB để kiểm tài khoản |

### Giới hạn lượt gọi

Vượt giới hạn trả 429, `code: AUTH_RATE_LIMITED` (trợ lý: `CHATBOT_RATE_LIMITED`), kèm `retryAfterSec`. Bộ đếm nằm trong bộ nhớ Backend.

| Nhóm | Mặc định | Tính theo |
|---|---|---|
| Đăng nhập | 10 lần sai / 15 phút; 20 lần sai / 15 phút; 100 lượt / 15 phút | Email; địa chỉ máy; địa chỉ máy |
| Đăng ký, đăng ký dòng họ | 10 / giờ | Địa chỉ máy |
| Quên mật khẩu | 5 / 15 phút; 5 / giờ và 10 / ngày | Địa chỉ máy; email |
| Đặt lại mật khẩu | 10 / 15 phút | Địa chỉ máy |
| Đổi mật khẩu | 10 / 15 phút | Tài khoản |
| Đổi mã đăng nhập mạng xã hội | 30 / 15 phút | Địa chỉ máy |
| Xem lời mời; nhận lời mời; tạo lời mời | 30 / 15 phút; 10 / 15 phút; 30 / giờ | Địa chỉ máy; địa chỉ máy; tài khoản |
| Tải tệp | 60 / 10 phút | Tài khoản |
| Gửi bài viết và kỷ niệm (chung một hạn mức) | 30 / 10 phút | Tài khoản |
| Bình luận; tin chat | 60 / 5 phút; 120 / 5 phút | Tài khoản |
| Tạo thanh toán | 10 / 10 phút | Tài khoản |
| Webhook SePay | 30 lần sai khóa / 15 phút | Địa chỉ máy |
| Trợ lý; xưng hô trên cây | 30 / phút; 120 / phút | Tài khoản |
| Các API `/api/ai` | 10 / phút | Tài khoản |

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
| POST | `/api/auth/login` | Public | Đăng nhập. Tài khoản bị từ chối: 403 kèm `rejection_reason` |
| POST | `/api/auth/forgot-password` | Public | Gửi mã đặt lại mật khẩu |
| POST | `/api/auth/reset-password` | Public | Đặt lại mật khẩu bằng mã. Sai mã, hết hạn hay email không có đều trả cùng một câu; sai 5 lần thì mã hết hiệu lực |
| POST | `/api/auth/register-clan` | Public | Đã ngừng: luôn trả 410 `ROUTE_GONE`. Dùng `/register-clan-manager` |
| POST | `/api/auth/register-clan-manager` | Public | Đăng ký dòng họ kèm tài khoản manager |
| GET | `/api/auth/me` | Token đăng nhập | Tài khoản hiện tại. Tài khoản chờ duyệt cũng gọi được |
| GET | `/api/auth/media-token` | Đăng nhập | Cấp token ảnh để gắn vào đường dẫn ảnh, ghi âm |
| GET | `/api/auth/google` | Public | Bắt đầu đăng nhập Google; chưa cấu hình thì 503 |
| GET | `/api/auth/google/callback` | Public | Google gọi về, chuyển hướng tới Frontend kèm mã dùng một lần. Lần đầu gắn vào tài khoản có sẵn (tìm theo email đã xác minh): mật khẩu cũ bị vô hiệu, token cũ bị thu hồi. Email chưa xác minh: lỗi `SOCIAL_EMAIL_UNVERIFIED` |
| GET | `/api/auth/facebook` | Public | Bắt đầu đăng nhập Facebook; chưa cấu hình thì 503 |
| GET | `/api/auth/facebook/callback` | Public | Facebook gọi về, như Google; nhưng không tự gắn vào tài khoản có sẵn theo email (`SOCIAL_EMAIL_UNVERIFIED`), chỉ nhận liên kết có từ trước hoặc đăng ký mới |
| POST | `/api/auth/oauth/exchange` | Public | Đổi mã dùng một lần (sống 60 giây) lấy token đăng nhập |
| GET | `/api/auth/social-registration` | Token đăng ký mạng xã hội | Thông tin điền sẵn cho form đăng ký |

## Lời mời

Prefix: `/api/invitations`

| Method | Endpoint | Quyền | Mô tả ngắn |
|---|---|---|---|
| GET | `/api/invitations/health` | Public | Kiểm tra module đang chạy |
| GET | `/api/invitations/verify` | Public | Xem lời mời theo token. 400 thiếu token, 404 không có, 409 đã dùng hoặc bị thu hồi, 410 hết hạn |
| POST | `/api/invitations/accept` | Public | Nhận lời mời, đặt mật khẩu. 400 `WEAK_PASSWORD`; 404, 409, 410 như trên; 409 `ACCOUNT_IN_OTHER_CLAN` |
| GET | `/api/invitations` | admin, manager | Danh sách lời mời |
| POST | `/api/invitations` | admin, manager | Tạo và gửi lời mời. Manager chỉ mời thành viên vào họ mình (403); email đang có tài khoản hoạt động: 409. Lời mời cũ còn chờ của email đó bị thu hồi. Gửi thư lỗi: 502 `INVITE_EMAIL_FAILED` |

## Hồ sơ và góc nhìn của tôi

Prefix: `/api/me`

| Method | Endpoint | Quyền | Mô tả ngắn |
|---|---|---|---|
| PUT | `/api/me/profile` | Đăng nhập | Hoàn thiện hoặc sửa hồ sơ, trả token mới. Member đã hoàn thiện hồ sơ mà gửi tiểu sử, ảnh đại diện: 403 (phải qua `/api/member/content/profile`). Ngày sinh sai: 400 |
| GET | `/api/me/context` | Đăng nhập | Dòng họ và người đang chọn làm góc nhìn |
| GET | `/api/me/context/people` | Đăng nhập | Danh sách người để chọn; `search`, `limit` (≤ 200). Bỏ người đã lưu trữ, bỏ người bị ẩn với member. 400 `CLAN_CONTEXT_REQUIRED` khi chưa có dòng họ |
| POST | `/api/me/context/person` | Đăng nhập | Chọn góc nhìn (chỉ ghi vào `account_people`). 400, 403, 404, 409 |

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
| GET | `/api/calendar/events/pending` | admin, manager | Sự kiện chung do thành viên gửi, đang chờ duyệt (manager: chỉ dòng họ của mình) |
| POST | `/api/calendar/events/:id/approve` | admin, manager | Kiểm tra ID sự kiện. Sau khi duyệt, cả họ thấy lịch chung và được nhắc. Người tạo nhận thông báo |
| POST | `/api/calendar/events/:id/reject` | admin, manager | Kiểm tra ID sự kiện và lý do tùy chọn (tối đa 500 ký tự). Sự kiện vẫn chỉ hiện với người tạo, kèm lý do từ chối |
| POST | `/api/calendar/reminders/run` | admin, manager | Chạy xử lý reminder đến hạn (manager: chỉ dòng họ của mình; admin: toàn hệ thống) |

Sự kiện lịch có `person_id` (gắn với người trên cây, có thể null) và `repeat_yearly` (lặp hằng năm: giỗ, sinh nhật). Cần chạy migration `2026_12_26_calendar_runtime_schema.sql`.
Member không nhận sự kiện, giỗ, sinh nhật của người bị ẩn. Lịch chung (`global`) do admin, manager tạo thì hiện ngay. Member gửi `global` (tạo hoặc sửa, kể cả sửa sự kiện chung đã duyệt của mình) thì sự kiện chờ duyệt: lưu `visibility = personal`, `approval_status = pending`, chỉ người tạo thấy trong lịch/nhắc/trợ lý; quản lý được báo. Mỗi sự kiện trả thêm `approval_status` (`approved`/`pending`/`rejected`) và `rejection_reason`. Cần chạy migration `2026_12_26_calendar_events_approval.sql` (thêm 2 cột đó; thiếu cột thì member gửi lịch chung và màn chờ duyệt báo lỗi 500, phần còn lại của lịch vẫn chạy).

## Billing

Prefix: `/api/billing`

| Method | Endpoint | Quyền | Mô tả ngắn |
|---|---|---|---|
| GET | `/api/billing/plans` | Đăng nhập | Lấy danh sách gói |
| GET | `/api/billing/clans/:clanId` | admin, manager | Lấy thông tin billing của dòng họ |
| GET | `/api/billing/clans/:clanId/payments` | admin, manager | Lịch sử thanh toán của dòng họ |
| POST | `/api/billing/admin/plans` | admin | Tạo gói |
| PUT | `/api/billing/admin/plans/:planId` | admin | Sửa gói |
| PATCH | `/api/billing/admin/clans/:clanId/manual-upgrade` | admin | Nâng cấp gói thủ công. Đã ghi xong mà đọc lại gói lỗi thì vẫn 200, `billing` là `null` |

## Payments

Prefix: `/api/payments`

| Method | Endpoint | Quyền | Mô tả ngắn |
|---|---|---|---|
| POST | `/api/payments/sepay/create` | manager, admin | Tạo thanh toán SePay |
| POST | `/api/payments/sepay/webhook` | Public/webhook | Nhận webhook SePay (cần khóa bí mật). Chỉ `transferType` = `in` được xác nhận; `out` trả 200 và bỏ qua, giá trị khác trả 400. Nội dung chứa mã của nhiều đơn: 200, không xác nhận đơn nào, lưu dấu vết vào từng đơn |
| GET | `/api/payments/status/:orderCode` | manager, admin | Kiểm tra trạng thái thanh toán. SePay lỗi hoặc quá hạn chờ vẫn trả 200 với trạng thái trong DB; `reconciliation.reason` có thể là `api_error`, `ambiguous_transfer` (nội dung có nhiều mã đơn) |
| PATCH | `/api/payments/:paymentId/cancel` | manager, admin | Hủy giao dịch đang chờ |

## Chatbot

Prefix: `/api/chatbot` (role admin, manager, member; giới hạn lượt gọi ở đầu tài liệu)

| Method | Endpoint | Mô tả ngắn |
|---|---|---|
| POST | `/api/chatbot/ask` | Hỏi chatbot. Response thêm `messageId` (id tin trả lời đã lưu, null nếu lưu lỗi), `personIds` (mọi id người được nhắc, người trọng tâm đứng đầu; `[]` nếu không có), `relationshipPath` (câu hỏi quan hệ; `[]` khi không có đường duy nhất) |
| GET | `/api/chatbot/history` | Lịch sử chat; mỗi tin trả lời có `feedbackRating` (1, -1 hoặc null) |
| DELETE | `/api/chatbot/history?clanId=` | Xóa lịch sử chat (ẩn mềm bằng `hidden_at`); bắt buộc `clanId` |
| POST | `/api/chatbot/messages/:id/feedback` | Đánh giá tin trả lời, body `{ rating, comment? }`, `rating` là 1 hoặc -1 |
| GET | `/api/chatbot/suggestions` | Gợi ý câu hỏi; mỗi gợi ý có `text`, `intent_hint`, và `hint` (vd "còn 5 ngày") cho gợi ý giỗ/sinh nhật sắp tới |
| POST | `/api/chatbot/message` | Tên khác của `/ask` |
| POST | `/api/chatbot/voice` | Hỏi bằng lời đã chuyển thành chữ; thiếu chữ thì 400 `VOICE_TRANSCRIPT_REQUIRED` |
| GET | `/api/chatbot/relationship/:id` | Người này là gì của tôi và nên gọi thế nào; hạn mức riêng 120 lượt / phút |
| GET | `/api/chatbot/path` | Đường quan hệ giữa hai người: `clanId`, `sourceId`, `targetId`. Member luôn đi từ hồ sơ của mình |

## Phân trang và lỗi validation

- Phân trang keyset cho `GET /api/member/notifications`, `GET /api/member/memories`, `GET /api/manager/events`, `GET /api/member/events`: query `limit`, `before_id`; response thêm `has_more`, `next_before_id`. Riêng manager/member events chỉ phân trang khi client gửi `limit` hoặc `before_id`, không gửi thì trả tất cả như cũ. Thông báo vẫn trả `unread_count`. `GET /api/manager/events` trang đầu (không có `before_id`) trả thêm `counts: { total, ongoing, ended }` cho cả dòng họ.
- Route ghi có validate đầu vào (`Backend/src/shared/validation/`). Dữ liệu sai trả 400:

```json
{ "success": false, "message": "<lỗi đầu tiên>", "errors": [{ "field": "email", "message": "..." }] }
```

- `unread_count` của `GET /api/member/notifications` là tổng số chưa đọc của tài khoản, không phải của trang đang trả.

## Dòng họ đích, giới hạn gói và mã lỗi liên quan

| `code` | HTTP | Khi nào |
|---|---|---|
| `PERSON_LIMIT_REACHED`, `ACCOUNT_LIMIT_REACHED`, `NO_SUBSCRIPTION`, `SUBSCRIPTION_EXPIRED` | 403 | Thêm người, duyệt, nhận lời mời, hoàn thiện hồ sơ, chuyển sang họ đã đầy, chưa có gói hoặc gói hết hạn |
| `PERSON_LIMIT_REACHED`, `NO_SUBSCRIPTION` | 409 | Bước ghi GEDCOM (chỉ đếm người tạo mới, không đếm người gộp) |
| `CLAN_MOVE_WITH_RELATIONS` | 400 | Vừa đổi dòng họ vừa đặt quan hệ trong một yêu cầu |
| `ACCOUNT_IN_OTHER_CLAN` | 409 | Lời mời dành cho tài khoản đang chờ hoặc bị từ chối ở họ khác |
| `INVITATION_INVALID` | 404 | Không tìm thấy lời mời khi xác minh hoặc nhận lời mời |
| `NO_CLAN` | 400, 403 | Tài khoản chưa thuộc dòng họ nào khi xem danh sách bài viết hoặc bình luận (400), hoặc khi thành viên xuất sổ gia phả PDF (403) |

- Admin gọi `PUT /clan-info`, `POST /people`, tạo gia đình, tính lại đời, đổi chính sách gia phả mà không gửi `clan_id`: 400 "Vui lòng chọn dòng họ (thiếu clan_id)".
- Xem trước GEDCOM trả thêm `plan_limit { ok, code, incoming, over_by, plan_name, person_limit, current_people }`; vượt gói thì cảnh báo đầu tiên có `code: "PLAN_LIMIT"`.
- Thông báo `approval_result` (socket `new_notification` và danh sách thông báo) có `id`, `link_url`, `is_read`, `created_at`; bỏ `createdAt`.

## AI qua Backend

Prefix: `/api/ai`

| Method | Endpoint | Quyền | Mô tả ngắn |
|---|---|---|---|
| POST | `/api/ai/event-form/generate` | admin, manager, `aiRateLimit` | Gọi Groq (qua backend) để sinh form sự kiện và danh sách task |
| POST | `/api/ai/genealogy/extract` | admin, manager, member, `aiRateLimit` | Đọc đoạn văn kể về gia đình, trả danh sách người và quan hệ nháp. Không ghi DB |
| POST | `/api/ai/fund-summary/generate` | admin, manager, member (như xem thống kê quỹ), `aiRateLimit` | Body `{period: month/quarter/year (bắt buộc), from?, to? (YYYY-MM-DD, phải đi cùng nhau, ≤ 3660 ngày), clan_id? (chỉ admin)}`. Server tự tính số liệu khoản đã duyệt trong kỳ (kỳ hiện tại nếu không có from/to): tổng thu/chi, chênh lệch, số dư đầu/cuối kỳ, số người đóng góp, top hạng mục chi/nguồn thu, số giao dịch lớn (≥ 10% tổng kỳ và ≥ 1.000.000 đ); không đưa tên người vào prompt. Trả `{success, clan_id, period, from, to, numbers, summary, unverified[], ai}` (`unverified` = số trong lời tóm tắt không có trong số liệu; `ai:false` khi kỳ không có giao dịch nên không gọi AI); 400 kỳ/khoảng ngày sai, 403 xem quỹ dòng họ khác, 503 `AI_UNAVAILABLE` khi thiếu GROQ_API_KEY/AI lỗi. Không ghi DB |
| POST | `/api/ai/person/:id/biography-draft` | admin, manager, member (quyền sửa hồ sơ người đó), `aiRateLimit` | Body `{purpose?: biography/memorial, tone?: formal/warm, length?: short/medium, language?: vi/en}`. Server tự đọc dữ kiện trên cây, trả bản nháp (có bản mẫu dự phòng khi AI lỗi); memorial chỉ cho người đã mất. Không ghi DB |
| POST | `/api/ai/post-draft/generate` | admin, manager, member (như quyền đăng bài), `aiRateLimit` | Body `{idea?≤1000, event_id?, kind?: meeting/anniversary/celebration/general, tone?: formal/friendly}` (cần `idea` hoặc `event_id`). `event_id` = id lịch số, `birthday-/death-<người>-<năm>` hoặc `manager-event-<id>-<ngày>`; server tự đọc dữ kiện trong dòng họ của người dùng (404 nếu không thấy/không được xem). Trả bản nháp `{success, draft:true, title, content, facts_used[], unverified[], options}` (`unverified` = ngày/giờ AI thêm mà đầu vào không có); 503 `AI_UNAVAILABLE` khi thiếu GROQ_API_KEY/AI lỗi. Không ghi DB |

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
| GET | `/api/public/landing?lang=` | Public | `{ success, lang, content }`; `content` = `{ sections: { <key>: { visible, tag, title, body, quote, image_url, items_custom, items[] } }, order[] }` hoặc `null`. Cache bộ nhớ 60s, xóa khi admin ghi |
| GET | `/api/public/landing/news/:id?lang=` | Public | Chi tiết một bài tin: `{ success, lang, item: { id, title, body, meta, image_url, link_url, content, ... } }`; 404 nếu bài/mục Tin tức bị ẩn, chưa tùy chỉnh hoặc không tồn tại. Danh sách công khai chỉ có `has_content`, không kèm nội dung dài |
| GET | `/api/admin/landing` | admin | Toàn bộ mục + mục con (kể cả ẩn), đủ vi/en; `tableMissing: true` nếu chưa migrate |
| PUT | `/api/admin/landing/sections/:key` | admin | Cập nhật mục (`hero`, `about`, `features`, `stats`, `news`, `guide`, `demo`, `benefits`, `benefits_why`, `news_latest`, `news_categories`, `news_subscribe`, `guide_videos`, `faq`, `footer`, `footer_contact`, `footer_links`, `footer_social`): tag/title/body/quote_vi/en, image_url, is_visible, sort_order; tự tạo dòng mục nếu chưa có |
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
| PUT | `/api/manager/clan-info` | admin, manager | Cập nhật thông tin dòng họ; trường không gửi thì giữ nguyên. Admin phải gửi `clan_id` (body hoặc query), thiếu thì 400 |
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
| DELETE | `/api/manager/members-archive` | admin, manager | Xóa vĩnh viễn **toàn bộ** kho lưu trữ, không lấy lại được |
| GET | `/api/manager/tree-edit-keys` | admin, manager | Danh sách temporary edit key |
| POST | `/api/manager/tree-edit-keys` | admin, manager | Tạo temporary edit key |
| GET | `/api/manager/pending` | admin, manager | Danh sách user chờ duyệt |
| POST | `/api/manager/approve/:id` | admin, manager | Duyệt user |
| POST | `/api/manager/reject/:id` | admin, manager | Từ chối user |
| GET | `/api/manager/pending-posts` | admin, manager | Bài viết chờ duyệt, kèm `review_version` |
| POST | `/api/manager/approve-post/:id` | admin, manager | Duyệt bài viết. Gửi `review_version` thì nội dung đã đổi trả 409 `CONTENT_CHANGED` |
| POST | `/api/manager/reject-post/:id` | admin, manager | Từ chối bài viết |
| GET | `/api/manager/pending-profiles` | admin, manager | Hồ sơ chờ duyệt, kèm `review_version` |
| POST | `/api/manager/approve-profile/:id` | admin, manager | Duyệt cập nhật hồ sơ. `review_version`, 409 như duyệt bài viết |
| POST | `/api/manager/reject-profile/:id` | admin, manager | Từ chối cập nhật hồ sơ |
| GET | `/api/manager/pending-memories` | admin, manager | Kỷ niệm chờ duyệt, kèm `review_version`; giờ hẹn dạng ISO `+07:00`. Không có kỷ niệm riêng tư (riêng tư không qua duyệt; duyệt/từ chối theo id trả 404) |
| GET | `/api/manager/memories/private-usage` | admin, manager | Mức dùng kỷ niệm riêng tư của từng thành viên trong họ: `{limits:{max_files,max_bytes}, members:[{account_id, person_id, display_name, files, bytes}]}`. Chỉ số đếm, không nội dung, không tên tệp. Admin gửi `?clan_id=`, thiếu thì 400 |
| POST | `/api/manager/approve-memory/:id` | admin, manager | Duyệt kỷ niệm. `review_version`, 409 như duyệt bài viết |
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
| PUT | `/api/manager/tasks/:id` | admin, manager | Sửa task; manager chỉ trong họ mình |
| DELETE | `/api/manager/tasks/:id` | admin, manager | Xóa task; manager chỉ trong họ mình |
| PATCH | `/api/manager/tasks/:id/complete` | admin, manager | Xác nhận hoàn thành; manager làm được với mọi task trong họ mình |
| GET | `/api/manager/clans/:clanId/family-tree` | admin, manager | Lấy cây gia phả theo dòng họ |
| PATCH | `/api/manager/clans/:clanId/family-tree/layout` | admin, manager | Lưu layout cây gia phả theo dòng họ |
| GET | `/api/manager/tree/duplicates` | admin, manager (dòng họ của mình; admin thêm `clan_id`) | Gợi ý cặp người có thể trùng lặp (chỉ đọc), query `limit` (≤100), `offset`. Trả `{success, clan_id, total, limit, offset, pairs:[{key, score, confidence: high/medium/low, reasons:[{code,points}], a, b}]}`; không có API tự gộp |
| GET | `/api/manager/tree/export.gedcom` | admin, manager (dòng họ của mình; admin thêm `clan_id`) | Tải file GEDCOM 5.5.1 UTF-8 (`Content-Disposition: attachment`, CRLF): INDI (NAME `Tên /Họ/`, SEX, BIRT/DEAT theo `*_date_precision`, PLAC = quê quán, NOTE = tiểu sử), FAM (HUSB/WIFE/CHIL, MARR), gồm cả quan hệ `visibility=managers`; không có SĐT/email/địa chỉ |
| POST | `/api/manager/tree/duplicates/dismiss` | admin, manager | Body `{person_a_id, person_b_id}`: lưu "không trùng" (bảng `genealogy_duplicate_dismissals`, tự tạo nếu thiếu) |
| POST | `/api/manager/tree/import.gedcom/preview` | admin, manager (admin phải gửi `clan_id`) | Xem trước tệp GEDCOM UTF-8, tối đa 5 MiB; không ghi gì. Quá cỡ: 413 `FILE_LIMIT` |
| POST | `/api/manager/tree/import.gedcom/commit` | admin, manager (admin phải gửi `clan_id`) | Ghi vào cây. Cần `idempotency_key`, `preview_hash`, `decisions`. 409 `PREVIEW_STALE` khi cây đã đổi sau lúc xem trước; 409 `IDEMPOTENCY_CONFLICT` khi dùng lại khóa cho nội dung khác |
| GET | `/api/manager/tree/genealogy-book.pdf` | admin, manager | Sổ gia phả PDF: `generation_from`, `generation_to`, `root_id`, `living_only`, `lang` |
| GET | `/api/manager/tree/audit` | admin, manager | Kiểm tra cây, trả danh sách chỗ sai hoặc nghi ngờ |
| POST | `/api/manager/tree/recompute-generations` | admin, manager | Tính lại số đời |
| GET | `/api/manager/tree/genealogy-policy` | admin, manager | Xem quy tắc gia phả của dòng họ |
| PUT | `/api/manager/tree/genealogy-policy` | admin, manager | Đổi quy tắc gia phả |
| GET | `/api/manager/tree/relation-overrides` | admin, manager | Các lần ghi quan hệ có bỏ qua cảnh báo; `limit` (≤ 500) |
| GET | `/api/manager/tree/kinship` | admin, manager | Cách gọi giữa hai người: `source_person_id`, `target_person_id`, `region` |
| POST | `/api/manager/tree/layout/batch` | admin, manager, member | Lưu bố cục nhiều thẻ một lần (`positions`); member cần khóa sửa |
| POST | `/api/manager/people/link/preview` | admin, manager, member | Xem trước việc nối quan hệ, không ghi |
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
| GET | `/api/manager/fund/transactions` | admin, manager | Lịch sử giao dịch quỹ, kèm `evidence_media_id` (ảnh minh chứng) |
| GET | `/api/manager/fund/export` | admin, manager | Export Excel quỹ |
| POST | `/api/manager/fund/import` | admin, manager | Import Excel quỹ |
| POST | `/api/manager/fund/approve` | admin, manager | Duyệt hoặc từ chối khoản đóng góp đang chờ; khoản đã xử lý trả 404 |
| GET | `/api/manager/fund/stats` | admin, manager | Thống kê quỹ |
| POST | `/api/manager/fund/income` | admin, manager | Thêm khoản thu |
| POST | `/api/manager/fund/expense` | admin, manager | Thêm khoản chi. Bắt buộc có `note` (thiếu thì 400) |

Member đi qua cổng vai trò của các route ghi cây nhưng phải có khóa sửa còn hạn, và chỉ sửa được thông tin, vị trí của người trong phạm vi.
Tạo hoặc xóa người, nối quan hệ (kể cả xem trước), tạo hoặc sửa gia đình, thêm con: member luôn nhận 403 (`shared/utils/treeEditPermissions.js`).

## Member

Prefix: `/api/member`

| Method | Endpoint | Quyền | Mô tả ngắn |
|---|---|---|---|
| GET | `/api/member/dashboard` | admin, manager, member | Dashboard member |
| GET | `/api/member/clan-stats` | admin, manager, member | Thống kê dòng họ, chỉ số liệu gộp (admin chọn `?clan_id=`; thành viên không tính người bị ẩn qua quan hệ nhạy cảm) |
| GET | `/api/member/genealogy-book.pdf` | admin, manager, member | Sổ gia phả PDF của dòng họ mình; member không thấy quan hệ bị ẩn |
| GET | `/api/member/notifications` | admin, manager, member | Danh sách thông báo |
| PATCH | `/api/member/notifications/read-all` | admin, manager, member | Đánh dấu tất cả thông báo đã đọc |
| PATCH | `/api/member/notifications/:id/read` | admin, manager, member | Đánh dấu một thông báo đã đọc |
| GET | `/api/member/profile` | admin, manager, member | Hồ sơ của tôi; member không thấy vợ/chồng, con của gia đình bị ẩn |
| PUT | `/api/member/profile` | admin, manager, member | Cập nhật hồ sơ cá nhân. Đổi `email` phải kèm `current_password`: thiếu 400 `CURRENT_PASSWORD_REQUIRED`, sai 400 `CURRENT_PASSWORD_INCORRECT`, email sai định dạng 400 `EMAIL_INVALID`; chung hạn mức thử với đổi mật khẩu. Đổi xong token cũ bị thu hồi, phản hồi có `token` mới |
| PUT | `/api/member/password` | admin, manager, member | Đổi mật khẩu |
| POST | `/api/member/tree-edit-session` | admin, manager, member | Xác thực temporary tree edit key |
| GET | `/api/member/chat` | admin, manager, member | Lịch sử của khung hỏi nhanh: 100 tin gần nhất, chung với `GET /api/chatbot/history` |
| POST | `/api/member/chat` | admin, manager, member | Hỏi trợ lý từ khung hỏi nhanh: cùng câu trả lời, bộ lọc quyền và hạn mức với `POST /api/chatbot/ask`. Chưa có dòng họ thì trả câu hướng dẫn |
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
| PATCH | `/api/member/posts/:id` | admin, manager, member | Sửa bài: tác giả còn ở họ đó, hoặc quản lý họ đó |
| DELETE | `/api/member/posts/:id` | admin, manager, member | Xóa bài, quyền như sửa |
| GET | `/api/member/submissions` | admin, manager, member | Danh sách đóng góp của tôi |
| GET | `/api/member/memories` | admin, manager, member | Danh sách kỷ niệm gia đình |
| GET | `/api/member/memories/reader-options` | admin, manager, member | Danh sách người có thể đọc kỷ niệm |
| GET | `/api/member/memories/private-quota` | admin, manager, member | Mức dùng kỷ niệm riêng tư của chính mình: `{quota:{used_files, used_bytes, max_files, max_bytes}}` |
| POST | `/api/member/memories` | admin, manager, member | Tạo kỷ niệm gia đình. `visibility: private` lưu ngay không qua duyệt; có tệp mà vượt hạn mức (10 tệp, 20 MB mỗi tài khoản) thì 409 `{code: "PRIVATE_MEMORY_QUOTA", quota}` |
| PATCH | `/api/member/memories/:id` | admin, manager, member | Sửa kỷ niệm: tác giả còn ở họ đó, hoặc quản lý họ đó. Kỷ niệm riêng tư của người khác trả 404 với mọi vai trò. Đổi sang riêng tư cũng tính hạn mức (409 như trên); thành viên mở riêng tư ra thì về `pending` |
| DELETE | `/api/member/memories/:id` | admin, manager, member | Xóa kỷ niệm, quyền như sửa (riêng tư của người khác: 404) |
| GET | `/api/member/fund/campaigns` | admin, manager, member | Danh sách chiến dịch quỹ |
| GET | `/api/member/fund/transactions` | admin, manager, member | Lịch sử giao dịch quỹ; member chỉ nhận `evidence_media_id` của khoản mình nộp |
| GET | `/api/member/fund/campaigns/:id` | admin, manager, member | Chi tiết chiến dịch quỹ |
| POST | `/api/member/fund/report-payment` | admin, manager, member | Báo đã thanh toán/đóng góp |
| GET | `/api/member/fund/stats` | admin, manager, member | Thống kê quỹ |
| POST | `/api/member/fund/income` | admin, manager, member | Thêm khoản thu; của member thì chờ duyệt |

## Genealogy API cấp root

Tên khác của các route trong `/api/manager`, khai ở `Backend/src/modules/genealogy/tree.routes.js`. Hai bên dùng chung một chuỗi kiểm quyền và kiểm dữ liệu (`treeRouteChains.js`). Không có `PATCH /api/families/:familyId`.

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

Tất cả route trong nhóm này yêu cầu đăng nhập với role `admin`, `manager` hoặc `member`. Riêng `GET /recordings/:id/audio` nhận **token ảnh** qua `?token=...`; token đăng nhập phải gửi bằng header.

| Method | Endpoint | Quyền | Mô tả ngắn |
|---|---|---|---|
| POST | `/api/voice/recordings` | admin, manager, member | Upload bản ghi âm |
| GET | `/api/voice/recordings` | admin, manager, member | Danh sách bản ghi âm |
| GET | `/api/voice/recordings/recipient-options` | admin, manager, member | Danh sách người nhận có thể gửi voice |
| GET | `/api/voice/recordings/:id` | admin, manager, member | Chi tiết bản ghi âm |
| POST | `/api/voice/recordings/:id/send` | admin, manager, member | Gửi bản ghi âm/transcript cho người nhận |
| GET | `/api/voice/recordings/:id/audio` | admin, manager, member | Stream file audio |
| POST | `/api/voice/recording-recipients/process-due` | admin | Chạy tay việc gửi ghi âm đến hạn của mọi dòng họ (bình thường tự chạy mỗi phút) |
| PATCH | `/api/voice/recordings/:id/transcript` | admin, manager, member | Sửa transcript |
| POST | `/api/voice/recordings/:id/retry` | admin, manager, member | Đưa bản ghi âm về hàng đợi xử lý lại |

## Realtime Socket.IO

Socket server chạy cùng backend chính.

Yêu cầu token đăng nhập qua `socket.handshake.auth.token` hoặc header `Authorization: Bearer <token>`. Kiểm giống API; token ảnh bị từ chối.
Kết nối bị ngắt khi token hết hạn, và máy chủ kiểm lại tài khoản mỗi 5 phút (`SOCKET_RECHECK_MS`).

### Client gửi lên server

| Event | Mô tả ngắn |
|---|---|
| `register_user` | Join room theo account/clan hiện tại |
| `family_tree_join` | Join room realtime cây gia phả |
| `person_editing_start` | Báo bắt đầu sửa một người trong cây; chỉ nhận từ quản lý hoặc thành viên có khóa sửa còn hạn bao gồm người đó |
| `person_editing_stop` | Báo dừng sửa một người trong cây |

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
| `pending_approval_changed` | Có thay đổi trong danh sách chờ duyệt; chỉ gửi tới tài khoản quản lý của họ đó |
| `chatbot_answered` | Trợ lý trả lời xong một câu của tài khoản |

## Endpoint frontend đang gọi nhưng chưa thấy route backend tương ứng

Các endpoint dưới đây xuất hiện trong frontend service nhưng không thấy route tương ứng trong các file route backend đã quét. Cần kiểm tra lại trước khi dùng.

| Method | Endpoint | Nơi gọi |
|---|---|---|
| GET | `/api/member/fund/overview` | `Frontend/src/api/memberService.js` |
| POST | `/api/member/fund/contribute` | `Frontend/src/api/memberService.js` |
