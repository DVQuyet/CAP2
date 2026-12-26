# Soát bảo mật mã nguồn 26/12/2026

Cách làm: đọc mã và viết test đơn vị cho hành vi đúng sau khi sửa. Không chạy ứng dụng, không dùng DB thật, không thử tấn công.
Nhánh `d2612c-bao-mat`, bắt đầu từ `160dc1f`. Phần được sửa: `Backend/src/{middleware,config,platform,shared}`, `Backend/server.js`,
`Frontend/src/{app,shared}`, hai tệp `vercel.json`. Phần còn lại (modules, socket, feature giao diện) chỉ ghi lại.

## Bảng tổng

| Mục | Kết luận |
|---|---|
| 1. Xác thực và phiên | Có vấn đề (B, J, K, N, P1, P2, P3) |
| 2. Phân quyền | Ổn ở các router đã đọc; xem phần "Chưa xem" |
| 3. Dữ liệu vào | Có vấn đề nhỏ (L); SQL dùng tham số `?` |
| 4. Đầu ra, header, log | Có vấn đề (D, E, H, I) |
| 5. Giới hạn lượt gọi | Có vấn đề (C, G, N) |
| 6. Tải và phục vụ tệp | Ổn, còn chuyện bộ nhớ (M) |
| 7. Giao diện | Đang rà |
| 8. Cấu hình, phụ thuộc | Có vấn đề (F); vài gói cũ |
| 9. Thanh toán, tác vụ nền | Khóa webhook ổn, còn G |
| Socket | Có vấn đề (A) |

## Mức Cao

### A. Một gói tin socket sai kiểu làm dừng cả máy chủ
- Chỗ: `Backend/server.js:218` (`person_editing_stop`).
- Hàm xử lý đồng bộ, đọc thuộc tính của dữ liệu gửi lên. Dữ liệu là `null` thì ném lỗi, không nơi nào bắt, tiến trình Node dừng.
  Người gửi chỉ cần một tài khoản đã đăng nhập; mọi người dùng khác mất kết nối.
- Cách sửa: đọc id qua một hàm chịu được mọi kiểu dữ liệu.
- Trạng thái: chưa sửa.

### B. Quên mật khẩu gửi mã tới email người dùng gõ, trong khi DB so email không phân biệt dấu
- Chỗ: `Backend/src/modules/auth/auth.controller.js` (xin mã đặt lại), `database/schema/init.sql:79` (`utf8mb4_unicode_ci`).
- Email có ký tự có dấu vẫn khớp tài khoản có email không dấu tương ứng, còn thư lại gửi tới địa chỉ vừa gõ.
  Hai địa chỉ đó có thể thuộc hai người, nên mã đặt lại có thể tới nhầm người và dẫn tới mất tài khoản.
- Cách sửa: chỉ nhận email ASCII ở các đường quên mật khẩu, đặt lại, đăng ký. Trong module auth nên gửi thư tới email lấy từ DB.
- Trạng thái: chưa sửa.

## Mức Vừa

### C. Giới hạn theo email đếm riêng từng biến thể dấu
- Chỗ: `Backend/src/middleware/authRateLimit.js` (`byEmail`, `clearLoginFailures`).
- DB coi các biến thể dấu của một email là một, bộ đếm lại coi là nhiều khóa. Hạn mức sai mật khẩu theo tài khoản vì thế không còn tác dụng.
- Cách sửa: gập khóa theo cùng cách DB so. Trạng thái: chưa sửa.

### D. Log lỗi DB in câu SQL đã ghép giá trị
- Chỗ: `Backend/src/config/db.js`; các nơi `console.error(..., error)` in cả đối tượng lỗi.
- mysql2 gắn `error.sql` là câu đã ghép giá trị: có thể gồm mã băm mật khẩu, email, nội dung bài. Ai đọc được log là đọc được dữ liệu đó.
- Cách sửa: bỏ giá trị khỏi lỗi ngay ở lớp DB. Trạng thái: chưa sửa.

### E. Trang web không có header chống nhúng khung nào đang thực thi
- Chỗ: `vercel.json`, `Frontend/vercel.json`. CSP mới ở chế độ báo cáo (chủ ý, có test giữ), không có `X-Frame-Options`, `nosniff`, `Referrer-Policy`.
- Trang khác có thể nhúng app vào khung để lừa bấm. Trạng thái: chưa sửa.

### F. Kết nối DB không kiểm chứng thư TLS theo mặc định
- Chỗ: `Backend/src/config/db.js` (`DB_SSL_REJECT_UNAUTHORIZED` mặc định `false`; bật lên vẫn chưa kiểm tên máy chủ).
- Kẻ đứng giữa đường mạng tới DB từ xa có thể giả máy chủ và lấy mật khẩu DB. Không đổi mặc định vì có thể làm hỏng bản đang chạy.
- Trạng thái: cần chủ dự án đặt `DB_SSL_REJECT_UNAUTHORIZED=true`.

### G. Giới hạn webhook thanh toán đếm cả lượt đúng khóa
- Chỗ: `Backend/src/middleware/authRateLimit.js` (`paymentWebhookRateLimit`). Chú thích nói chỉ tính sai khóa, mã lại tính mọi 4xx.
- Nhiều giao dịch thật không khớp đơn (404/400) làm webhook bị chặn, đơn đã trả tiền không được ghi nhận. Trạng thái: chưa sửa.

### P1. Đổi email đăng nhập không hỏi mật khẩu
- Chỗ: `Backend/src/modules/member/memberProfile.controller.js` (`saveProfile`).
- Ai mượn được phiên đang mở có thể đổi email rồi đặt lại mật khẩu. Cách sửa: hỏi mật khẩu hiện tại, kiểm định dạng, báo về email cũ.
- Trạng thái: chưa sửa, thuộc phần người khác.

### P2. Đăng nhập Google/Facebook tự gắn vào tài khoản có email chưa xác minh
- Chỗ: `Backend/src/modules/auth/socialAuth.accounts.js` (`resolveSocialLogin`), `auth.controller.js` (`register`), `clan.controller.js` (`registerClanWithManager`).
- Người khác đăng ký trước bằng email của bạn thì vẫn giữ mật khẩu sau khi bạn đăng nhập Google vào đúng tài khoản đó.
- Cách sửa: khi gắn lần đầu thì đặt mật khẩu ngẫu nhiên và thu hồi token cũ, hoặc xác minh email lúc đăng ký.
- Trạng thái: cần chủ dự án quyết.

## Mức Thấp

- **H.** `Backend/server.js:318`: bộ xử lý lỗi chung trả `error.message` thô với mọi lỗi 4xx, kể cả lỗi thư viện. Chưa sửa.
- **I.** `Backend/server.js:28`: origin lạ bị trả 500 kèm log stack, và phản hồi đó thiếu header bảo mật vì `cors` chạy trước. Chưa sửa.
- **J.** `jwt.verify` không ghi rõ thuật toán (`server.js:121`, `authMiddleware.js:99,170`, `mediaReferenceGuard.js:43`, `mediaAccess.js:23`,
  `modules/auth/socialAuth.service.js:31`). Thư viện v9 với khóa chuỗi chỉ nhận HS*, nên đây là làm chắc thêm. Chưa sửa.
- **K.** `Backend/src/config/jwt.js`: `JWT_SECRET` ngắn vẫn chạy, không cảnh báo. Chưa sửa.
- **N.** Socket chỉ kiểm hạn token lúc kết nối; sự kiện socket không giới hạn lượt. Chưa sửa.
- **P3.** `Backend/src/modules/auth/auth.routes.js`: OAuth không dùng `state`; `Frontend/src/features/auth/pages/AuthCallback.jsx:39` còn nhận `token` thẳng từ URL.
  Người khác có thể khiến trình duyệt đăng nhập vào tài khoản của họ. Phần người khác.
- **P4.** `auth.controller.js` (`resetPasswordWithCode`): câu báo lỗi khác nhau cho biết email có tài khoản hay không. Phần người khác.
- **P5.** `memberAccount.controller.js` (`changePassword`): còn nhánh so bản rõ với cột mật khẩu, nên bỏ. Phần người khác.
- **P6.** `invitation.controller.js` (`acceptInvitation`): đặt mật khẩu nhưng không ghi `password_changed_at`, không xóa cache tài khoản. Phần người khác.
- **P7.** `voice/backend/backendRoutes.js` (gửi bản ghi, khoảng dòng 739): lỗi 500 trả `error.message` thô. Phần người khác.
- **P8.** `memberPosts.helpers.js` (`postInteractionErrorResponse`): trả mã lỗi DB cho client. Phần người khác.

## Ghi chú

- **L.** `mediaReferenceGuard` chỉ kiểm khóa dạng `*_media_id`, `*_url`, dừng ở độ sâu 4 và không thấy body multipart. Đang kiểm nơi có thể lọt.
- **M.** Upload tới 50 MB giữ trong RAM trong khi TiDB chỉ nhận khoảng 6 MB mỗi dòng. Nên đặt biến giới hạn khoảng 6 MB. Cần chủ dự án quyết.
- `fund.service.js` (`exportFundExcel`): `campaign_id`, `year` ghép vào tên tệp tải về, nên làm sạch.
- `shared/utils/treeEditPermissions.js`: khóa sửa cây lưu bản rõ trong DB; khóa ngẫu nhiên, gắn tài khoản, sống 1 giờ nên rủi ro thấp.
- Gói lâu không cập nhật: `exceljs` 4.4.0, `aos` 2.3.4. Không nâng trong đợt này.

## Đã xem và thấy ổn

- `JWT_SECRET` bắt buộc; quyền đọc lại từ DB mỗi request; đổi mật khẩu thu hồi token; token xem ảnh tách riêng.
- Mã đặt lại mật khẩu ngẫu nhiên, lưu dạng băm, 5 lần thử, 15 phút; bcrypt cost 10; thời gian đăng nhập đều nhau.
- SQL dùng `?`; tên cột ghép đều lấy từ danh sách cố định trong mã.
- Tệp tải lên nhận diện theo nội dung, không nhận SVG/HTML; đường dẫn chặn `..` và liên kết tượng trưng; trả về kèm `nosniff`.
- Webhook SePay so khóa thời gian đều, bắt buộc có khóa, bỏ trường bí mật trước khi lưu.
- fund, post, memory, moderation, archive, manager member, me đều đối chiếu dòng họ.

## Chưa xem

- Đang rà tiếp: giao diện, calendar, chatbot, thống kê họ, sự kiện và công việc, phần còn lại của `shared/validation`.
