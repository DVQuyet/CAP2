# Soát bảo mật mã nguồn 26/12/2026

Cách làm: đọc mã và viết test đơn vị cho hành vi đúng sau khi sửa. Không chạy ứng dụng, không dùng DB thật, không thử tấn công.
Nhánh `d2612c-bao-mat`, bắt đầu từ `160dc1f`, đã gộp `d2612-gop` ngày 26/12. Phần được sửa: `Backend/src/{middleware,config,platform,shared}`,
`Backend/server.js`, `Frontend/src/{app,shared}`, hai tệp `vercel.json`. Phần còn lại (modules, socket, voice, feature giao diện) chỉ ghi lại.
Số dòng dưới đây tính theo mã sau khi gộp; mục đã sửa thì chỉ ghi tệp.

## Bảng tổng

| Mục | Kết luận |
|---|---|
| 1. Xác thực và phiên | Có vấn đề: B, Q đã sửa; P1, P2, P3, P4, P5, P6 còn mở |
| 2. Phân quyền | Ổn, xem bảng theo router bên dưới; P9 cần quyết |
| 3. Dữ liệu vào | SQL ổn; O đã sửa; L là ghi chú |
| 4. Đầu ra, header, log | D, E, H, I đã sửa; P7, P8 còn mở |
| 5. Giới hạn lượt gọi | C, G đã sửa; N còn một phần |
| 6. Tải và phục vụ tệp | Ổn |
| 7. Giao diện | O đã sửa; P3 còn mở; phần còn lại ổn |
| 8. Cấu hình, phụ thuộc | F cần chủ dự án đặt biến; vài gói cũ |
| 9. Thanh toán, tác vụ nền | Ổn sau khi sửa G |

Số phát hiện: 2 Cao, 9 Vừa, 11 Thấp.

## Mức Cao

### A. Một gói tin socket sai kiểu làm dừng cả máy chủ
- Chỗ: `Backend/server.js` (sự kiện `person_editing_stop`), nay ở `Backend/src/socket/realtimeServer.js`.
- Hàm xử lý đồng bộ, đọc thuộc tính của dữ liệu gửi lên. Dữ liệu là `null` thì ném lỗi, không nơi nào bắt, tiến trình Node dừng.
  Chỉ cần một tài khoản đã đăng nhập; mọi người dùng khác mất kết nối.
- Cách sửa: đọc id qua một hàm chịu được mọi kiểu dữ liệu.
- Trạng thái: đã sửa. Nhánh này sửa ở `11ec434`; nhánh tích hợp cũng đã sửa khi tách `realtimeServer.js`, lúc gộp giữ bản của nhánh tích hợp.

### B. Mã đặt lại mật khẩu có thể gửi nhầm người
- Chỗ: `Backend/src/modules/auth/auth.controller.js:342` và `database/schema/init.sql:79` (`utf8mb4_unicode_ci`).
- DB so email không phân biệt dấu, nên email có ký tự có dấu vẫn khớp tài khoản có email không dấu tương ứng. Thư lại gửi tới địa chỉ vừa gõ,
  không phải địa chỉ trong DB. Hai địa chỉ có thể thuộc hai người, nên có thể mất tài khoản.
- Cách sửa: quên mật khẩu, đặt lại mật khẩu, đăng ký, đăng ký dòng họ chỉ nhận email ASCII (`middleware/plainEmail.js`).
  Đăng nhập không chặn, để không khóa tài khoản cũ lỡ có ký tự lạ.
- Trạng thái: đã sửa ở `2401f6d`. Nên làm thêm trong module auth: gửi thư tới email đọc từ DB thay vì email người dùng gõ.

## Mức Vừa

### C. Giới hạn theo email đếm riêng từng biến thể dấu
- Chỗ: `Backend/src/middleware/authRateLimit.js`.
- DB coi các biến thể dấu của một email là một, bộ đếm lại coi là nhiều khóa, nên hạn mức sai mật khẩu theo tài khoản không còn tác dụng.
- Trạng thái: đã sửa ở `fdb1c99`; khóa đếm nay gập theo cùng cách DB so.

### D. Log lỗi DB in câu SQL đã ghép giá trị
- Chỗ: `Backend/src/config/db.js`; nhiều nơi `console.error(..., error)` in cả đối tượng lỗi.
- mysql2 gắn vào lỗi câu đã ghép giá trị: có thể gồm mã băm mật khẩu, email, nội dung bài. Ai đọc được log là đọc được dữ liệu đó.
- Trạng thái: đã sửa ở `940beb5`; lỗi nay chỉ mang câu mẫu còn dấu `?`. Còn lại: câu báo trùng khóa của DB vẫn chứa giá trị bị trùng (vd email).

### E. Trang web không có header chống nhúng khung nào đang thực thi
- Chỗ: `vercel.json`, `Frontend/vercel.json`.
- Trang khác nhúng được app vào khung để lừa bấm; link mời mang mã trên URL cũng không có chính sách referrer rõ ràng.
- Trạng thái: đã sửa ở `fbbee70` (`X-Frame-Options`, `nosniff`, `Referrer-Policy`, `Permissions-Policy`). CSP vẫn ở chế độ báo cáo
  vì dự án chủ ý giữ như vậy (`Frontend/tests/vercelHeaders.test.js`); chuyển sang chặn khi hết báo vi phạm là việc cần chủ dự án quyết.

### F. Kết nối DB không kiểm chứng thư TLS theo mặc định
- Chỗ: `Backend/src/config/db.js`, `Backend/.env.example:38` (`DB_SSL_REJECT_UNAUTHORIZED=false`).
- Kẻ đứng giữa đường mạng tới DB từ xa có thể giả máy chủ DB và lấy mật khẩu.
- Trạng thái: **cần chủ dự án đặt `DB_SSL_REJECT_UNAUTHORIZED=true`** trên máy chủ thật rồi xem app còn nối được DB.
  Không đổi mặc định vì có thể làm hỏng bản đang chạy. Ở `e6c6005`: bật lên thì kiểm cả tên máy chủ, chưa bật thì cảnh báo khi khởi động.

### G. Giới hạn webhook thanh toán đếm cả lượt đúng khóa
- Chỗ: `Backend/src/middleware/authRateLimit.js` (`paymentWebhookRateLimit`).
- Mã tính mọi lỗi 4xx, nên 30 giao dịch thật không khớp đơn trong 15 phút làm webhook bị chặn và đơn đã trả tiền không được ghi nhận.
- Trạng thái: đã sửa ở `1d3ea80`; nay chỉ tính lượt sai khóa (401).

### O. URL ảnh/tệp do thành viên gửi được đặt thẳng vào liên kết
- Chỗ: `Backend/src/middleware/mediaReferenceGuard.js`, `Frontend/src/shared/utils/media.js`; hiện ở trang kỷ niệm và trang duyệt bài.
- Máy chủ nhận URL với giao thức bất kỳ, giao diện đặt vào `href`. Người khác bấm vào thì mã có thể chạy trong phiên của họ,
  mà token đăng nhập nằm ở localStorage.
- Trạng thái: đã sửa ở `c4cb1c1`. Máy chủ trả 400 với giao thức ngoài http(s), đường dẫn nội bộ, dữ liệu ảnh nhúng; giao diện bỏ URL lạ của bản ghi cũ.

### Q. Token xem ảnh mở được kết nối socket
- Chỗ: `Backend/server.js` (xác thực socket), nay ở `Backend/src/socket/socketAuth.js`.
- Token xem ảnh nằm trên URL nên dễ lộ hơn token đăng nhập, nhưng socket không kiểm loại token. Ai có nó sẽ nghe được sự kiện của dòng họ.
- Trạng thái: đã sửa. Nhánh này sửa ở `2ae6689`; nhánh tích hợp cũng đã sửa, lúc gộp giữ bản của nhánh tích hợp.

### P1. Đổi email đăng nhập không hỏi mật khẩu
- Chỗ: `Backend/src/modules/member/memberProfile.controller.js:74`.
- Ai mượn được phiên đang mở có thể đổi email rồi đặt lại mật khẩu, chủ tài khoản mất quyền vào. Email mới cũng không được kiểm định dạng.
- Cách sửa: hỏi mật khẩu hiện tại khi email thay đổi, kiểm định dạng (dùng lại quy tắc của `plainEmail.js`), báo về email cũ.
- Trạng thái: chưa sửa, thuộc phần người khác.

### P2. Đăng nhập Google/Facebook tự gắn vào tài khoản có email chưa xác minh
- Chỗ: `Backend/src/modules/auth/socialAuth.accounts.js:130`, `auth.controller.js` (`register`), `clan.controller.js` (`registerClanWithManager`).
- Đăng ký không xác minh email. Người khác đăng ký trước bằng email của bạn thì vẫn giữ mật khẩu sau khi bạn đăng nhập Google vào đúng tài khoản đó.
- Cách sửa: khi gắn lần đầu thì đặt mật khẩu ngẫu nhiên và thu hồi token cũ, hoặc xác minh email lúc đăng ký.
- Trạng thái: cần chủ dự án quyết.

## Mức Thấp

Đã sửa:
- **H.** Bộ xử lý lỗi chung trả câu báo của thư viện cho client. Đã sửa ở `190a898` (`middleware/errorHandler.js`).
- **I.** Origin lạ bị trả 500 kèm log stack, phản hồi thiếu header bảo mật. Đã sửa ở `190a898`: trả 403, header đặt trước CORS.
- **J.** `jwt.verify` không ghi rõ thuật toán. Đã sửa ở `2ae6689` qua `verifyJwt`. Thư viện hiện tại với khóa chuỗi vốn chỉ nhận HS*, nên đây là làm chắc thêm.
  Còn hai chỗ chưa đổi vì người khác đang sửa: `shared/utils/mediaAccess.js:23`, `modules/auth/socialAuth.service.js:31`.
- **K.** `JWT_SECRET` ngắn không được cảnh báo. Đã sửa ở `e6c6005`: dưới 32 ký tự thì cảnh báo khi khởi động.

Chưa sửa:
- **N.** Sự kiện socket không giới hạn lượt; mỗi `person_editing_start` là một truy vấn DB (`Backend/src/socket/realtimeServer.js`).
  Phần token hết hạn mà socket vẫn mở thì nhánh tích hợp đã sửa (`sessionWatch.js`). Chưa có giới hạn riêng: `/api/member/reminders`, tạo lịch, báo đóng quỹ,
  xuất PDF sổ gia phả. Phần người khác.
- **P3.** `Backend/src/modules/auth/auth.routes.js:168,170`: đăng nhập mạng xã hội không dùng `state`; `Frontend/src/features/auth/pages/AuthCallback.jsx:39`
  còn nhận `token` thẳng từ URL. Người khác có thể khiến trình duyệt đăng nhập vào tài khoản của họ mà người dùng không biết. Phần người khác.
- **P4.** `auth.controller.js:404`: câu "còn n lần thử" khác câu chung, cho biết email có tài khoản. Phần người khác.
- **P5.** `memberAccount.controller.js:69`: còn nhánh so bản rõ với cột mật khẩu. Ai đọc được mã băm sẽ dùng chính mã băm làm mật khẩu hiện tại. Nên bỏ. Phần người khác.
- **P6.** `invitation.controller.js:360`: đặt mật khẩu nhưng không ghi `password_changed_at`, không xóa cache tài khoản, nên token cũ (nếu có) còn dùng được. Phần người khác.
- **P7.** `voice/backend/backendRoutes.js:737`: lỗi 500 trả `error.message` thô, có thể lộ chi tiết SQL. Phần người khác.
- **P8.** `memberPosts.helpers.js` (`postInteractionErrorResponse`): trả mã lỗi DB cho client. Phần người khác.

## Ghi chú

- **P9.** `memberNotification.controller.js:122` (`POST /api/member/reminders`): thành viên thường ghi thẳng vào bảng `events` chung của họ, trong khi
  sự kiện của họ vốn do quản lý tạo. Cần chủ dự án quyết có giữ không.
- **L.** `mediaReferenceGuard` nhận diện theo tên trường (`*_media_id`, `*_url`), dừng ở độ sâu 4 và không thấy body multipart.
  Đã tìm trong các route hiện có và chưa thấy trường nào lọt. Route mới phải giữ cách đặt tên này.
- Giới hạn tải 50 MB trong RAM đã được nhánh tích hợp hạ còn 5,9 MB (`config/uploadLimits.js`).
- `fund.service.js:90`: `campaign_id`, `year` từ query ghép vào tên tệp tải về, nên ép về số.
- `shared/utils/treeEditPermissions.js`: khóa sửa cây lưu cả bản rõ (`raw_key`) dù đã có `key_hash`. Khóa ngẫu nhiên, gắn tài khoản, sống 1 giờ nên rủi ro thấp.
  Tệp này còn `CREATE/ALTER TABLE` trong `src/`, trái quy ước CLAUDE.md.
- Các route trợ lý (`/ask`, `/message`, `/voice`, feedback, xóa lịch sử) kiểm dữ liệu trong handler, không gắn schema chung.
- Ảnh QR, minh chứng quỹ mở bằng `window.open(..., '_blank')` không có `noopener` (`CampaignLedgerModal.jsx:59`, `TransactionDetailModal.jsx:29`); đích là API của mình nên rủi ro rất thấp.
- Token đăng nhập ở localStorage: mã lạ chạy được trên trang là đọc được token. Vì vậy nên sớm chuyển CSP sang chặn.
- Gói lâu không cập nhật: `exceljs` 4.4.0, `aos` 2.3.4. Không nâng và không chạy `npm audit` trong đợt này.

## Phân quyền theo router

| Router | Đăng nhập và vai trò | Đúng dòng họ |
|---|---|---|
| `/api/auth`, `/api/public`, `/api/invitations` (xem, nhận) | Công khai có chủ ý, có giới hạn lượt | Không áp dụng |
| `/api/me` | Mọi tài khoản, kể cả chờ duyệt | Chỉ dữ liệu của mình |
| `/api/member` | member, manager, admin | Theo tài khoản, bỏ qua `clan_id` gửi lên |
| `/api/manager`, router cây | manager, admin; sửa cây cho thành viên cần khóa tạm | `getManagerClanId` / `resolveManagedClanId` |
| `/api/admin`, `/api/admin/landing` | admin | Mọi họ |
| `/api/billing`, `/api/payments` | manager, admin; `/billing/plans` chỉ cần đăng nhập; webhook dùng khóa bí mật | Kiểm trong service |
| `/api/calendar` | member, manager, admin | Chỉ admin chọn được họ khác |
| `/api/chatbot`, `/api/ai` | member, manager, admin (vài route chỉ manager, admin) | `canAccessClan`, `resolveClanId` |
| `/api/media`, `/uploads` | Token đăng nhập hoặc token xem ảnh | `mediaAccess.canRead` |
| `/api/upload*` | Đăng nhập và có tài khoản | Lấy họ từ tài khoản |
| `/api/voice` | Đăng nhập | Kiểm trong handler |

`tests/permissions.matrix.test.js` đối chiếu mọi route với `config/routePermissions.js`.

## Đã xem và thấy ổn

- `JWT_SECRET` bắt buộc; quyền đọc lại từ DB mỗi request (nhớ tạm 30 giây); đổi mật khẩu thu hồi token; API không dùng cookie nên không có CSRF.
- Mã đặt lại mật khẩu ngẫu nhiên, lưu dạng băm, 5 lần thử, 15 phút; bcrypt cost 10; thời gian đăng nhập đều nhau.
- SQL dùng `?`; tên cột ghép đều lấy từ danh sách cố định trong mã.
- Tệp tải lên nhận diện theo nội dung, không nhận SVG/HTML; đường dẫn chặn `..` và liên kết tượng trưng; trả về kèm `nosniff`.
- Webhook SePay so khóa thời gian đều, bắt buộc có khóa, bỏ trường bí mật trước khi lưu; `raw_response` không trả cho client.
- Email HTML đều escape chữ người dùng nhập; ô Excel chặn công thức; ảnh SVG xuất ra escape chữ.
- Giao diện: `dangerouslySetInnerHTML` chỉ chứa CSS tĩnh; trang đích sau đăng nhập chỉ nhận đường dẫn nội bộ; video hướng dẫn chỉ nhúng nguồn cho phép;
  token xem ảnh chỉ gắn vào URL của API mình; service worker không lưu phản hồi API; đăng xuất xóa mọi token.

## Chưa xem

- Mã xử lý câu hỏi bên trong trợ lý (các handler, parser): chỉ xem lớp kiểm quyền phía trước.
- Các thay đổi mới của nhánh tích hợp: chỉ đọc kỹ phần socket, giới hạn tệp, quyền xem tệp; phần còn lại chưa rà lại.
- Script trong `Backend/scripts`, workflow CI, cấu hình thật trên Render/Vercel/TiDB, giá trị biến môi trường.
- Lỗ hổng đã công bố của gói phụ thuộc (chưa chạy `npm audit`).
- Chạy thật trên trình duyệt với header mới: mới kiểm bằng test cấu hình.
