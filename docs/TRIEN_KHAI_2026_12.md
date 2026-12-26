# Đưa bản tháng 12/2026 lên môi trường thật

Viết ngày 26/12/2026, theo mã ở commit `a4d4f82` (nhánh tích hợp `d2612-gop`). So sánh "trước/sau" lấy `origin/main` (25/11/2026) làm mốc,
vì chưa kiểm được bản nào đang chạy thật. Chưa bước nào dưới đây được thử trên DB thật.

Nơi chạy, theo cấu hình trong repo:

| Phần | Nơi chạy | Căn cứ |
| --- | --- | --- |
| Frontend | Vercel (chỉ phục vụ tệp tĩnh) | `vercel.json` |
| Backend | Render | địa chỉ mặc định ở `Frontend/src/services/api.js:5` và `connect-src` trong `vercel.json` |
| Database | TiDB Cloud | `docs/SAO_LUU.md` |

**Thứ tự ngắn gọn:** sao lưu → chạy migration → đặt biến môi trường → đưa Backend lên → đưa Frontend lên ngay sau đó → việc làm tay → thử 19 bước.
Làm vào giờ ít người dùng. Chưa kiểm Render và Vercel có tự triển khai khi đẩy lên `main` hay không: **nếu có thì phải chạy migration trước khi đẩy**.

## A. Sao lưu và migration

### A1. Sao lưu

1. GitHub → Actions → "Sao lưu database" → Run workflow. Chờ xanh, tải tệp về máy, giải mã thử (cách làm: `docs/SAO_LUU.md`).
2. Đếm và ghi lại để so sau khi chạy:

```sql
SELECT (SELECT COUNT(*) FROM people) AS people, (SELECT COUNT(*) FROM accounts) AS accounts,
       (SELECT COUNT(*) FROM families) AS families, (SELECT COUNT(*) FROM archived_members) AS archived;
-- Số dòng lưu trữ sẽ bị migration 4 xóa:
SELECT COALESCE(SUM(so_dong - 1), 0) AS se_xoa
FROM (SELECT COUNT(*) AS so_dong FROM archived_members WHERE account_id IS NOT NULL GROUP BY account_id HAVING COUNT(*) > 1) t;
```

Bản sao lưu là đường duy nhất để lấy lại dữ liệu mà migration 3 và 4 bỏ đi.

### A2. Mười migration mới so với `main`

Thư mục `database/migrations/`. Cột "khóa bảng" là ước lượng, **chưa đo**: dữ liệu thật ghi nhận ngày 25/11 còn nhỏ (119 người, 2 tài khoản), nên mỗi file dự kiến tính bằng giây.

| # | File | Làm gì | Có sửa/xóa dữ liệu? | Chạy lại được? | Khóa bảng khi dữ liệu lớn | Nếu chưa chạy |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | `2026_12_01_chatbot_clarification_memory.sql` | Tạo 2 bảng nhớ câu hỏi lại và lựa chọn của trợ lý | Không | Được | Không đáng kể | Trợ lý nhớ tạm trong bộ nhớ, khởi động lại là mất |
| 2 | `2026_12_02_gedcom_imports.sql` | Tạo bảng ghi lần nhập GEDCOM | Không | Được | Không đáng kể | Bước ghi GEDCOM lỗi |
| 3 | `2026_12_26_archived_members_account_json.sql` | Kho lưu trữ chỉ giữ lại email của tài khoản, bỏ mật khẩu băm và các trường khác | **Có, sửa mọi dòng; không hoàn lại được** | Được | Khóa các dòng của `archived_members` trong lúc chạy | Mật khẩu băm cũ còn nằm trong kho |
| 4 | `2026_12_26_archived_members_unique_account.sql` | Mỗi tài khoản chỉ giữ dòng lưu trữ mới nhất, rồi tạo khóa duy nhất | **Có, xóa dòng trùng** | Được | Đọc cả bảng và tạo chỉ mục trên `archived_members` | Xóa người hai lần sinh hai dòng; phục hồi một dòng thì người đó vẫn bị ẩn |
| 5 | `2026_12_26_bo_sung_cot_va_chi_muc.sql` | Thêm 2 cột nếu thiếu và 9 chỉ mục | Không | Được | Tạo chỉ mục đọc hết bảng | Chạy được nhưng chậm hơn khi dữ liệu lớn |
| 6 | `2026_12_26_calendar_events_approval.sql` | Thêm `approval_status` (mặc định `approved`), `rejection_reason` và một chỉ mục cho `calendar_events` | Không; lịch đang có thành "đã duyệt" nhờ giá trị mặc định | Được | Thêm cột và tạo chỉ mục trên `calendar_events` | Thành viên gửi sự kiện chung và màn chờ duyệt của quản lý lỗi 500; xem lịch, lịch cá nhân, lịch chung của quản lý vẫn chạy |
| 7 | `2026_12_26_calendar_runtime_schema.sql` | Thêm cột và chỉ mục cho lịch, điền ngày bắt đầu/kết thúc còn trống | Có, chỉ điền chỗ trống trong `events` | Được | Tạo chỉ mục trên `calendar_events` và `events` | Thiếu cột thì mở lịch lỗi 500 |
| 8 | `2026_12_26_password_reset_failed_attempts.sql` | Thêm cột đếm sai mã đặt lại mật khẩu nếu thiếu | Không | Được | Không đáng kể | DB cũ thiếu cột mà bật `DISABLE_RUNTIME_DDL` thì quên mật khẩu lỗi |
| 9 | `2026_12_27_member_tree_edit_keys.sql` | Tạo bảng khóa sửa cây `member_tree_edit_keys` nếu chưa có, thêm cột `raw_key` nếu thiếu (trước đây mã tự làm khi đang chạy) | Không | Được | Chưa đo; bảng đã có đủ cột thì không đổi gì | DB cũ chưa có bảng: quản lý cấp khóa sửa cây lỗi 500; thành viên coi như chưa được cấp khóa |
| 10 | `2026_12_27_posts_indexes.sql` | Thêm 2 chỉ mục cho bảng `posts`: "Bài của tôi" và bảng tin của dòng họ | Không | Được | Chưa đo; tạo chỉ mục đọc hết bảng `posts`, nên chạy lúc vắng | Chạy được nhưng chậm hơn khi nhiều bài viết |

Phục hồi thành viên không cần dữ liệu mà migration 3 bỏ: lưu trữ không xóa dòng trong bảng `accounts`.

### A3. Cách chạy

```powershell
cd Backend
npm ci            # có thư viện mới (pdfkit), không bỏ qua
npm run migrate   # node scripts/migrate.js
```

- Kiểm `DB_HOST` và `DB_NAME` trước khi chạy. `Backend/.env.local`, nếu có, được dùng trước `.env`.
- Lệnh chạy theo thứ tự: `database/schema/*.sql` → các migration chưa chạy → các hàm `ensure*()` cũ. Mỗi migration chạy một lần, ghi tên vào bảng `schema_migrations` (`Backend/scripts/sqlFiles.js`).
- Hai lệnh chạy cùng lúc không giẫm nhau: lệnh sau chờ tối đa 120 giây.
- Kết thúc đúng thì in `Hoàn tất: file .sql xong; ensure X/X bước thành công`. Hai số khác nhau hoặc mã thoát là 1 thì **dừng, chưa đưa mã lên**; sửa lỗi rồi chạy lại.
- `RUN_MIGRATIONS_ON_START=true` chạy lúc Backend khởi động đúng ba bước trên (cả file `.sql`); file `.sql` lỗi thì Backend báo lỗi và dừng. Backend nhận request ngay trong lúc migrate còn chạy, nên vẫn nên chạy `npm run migrate` bằng tay trước khi đưa mã lên.

### A4. Kiểm sau khi chạy

```sql
SELECT filename, applied_at FROM schema_migrations ORDER BY filename;   -- phải có đủ 10 file ở trên
SELECT account_id, COUNT(*) FROM archived_members WHERE account_id IS NOT NULL GROUP BY account_id HAVING COUNT(*) > 1;   -- không có dòng nào
SELECT COUNT(*) FROM archived_members WHERE JSON_LENGTH(account_json) > 1;   -- 0
SELECT TABLE_NAME, COLUMN_NAME FROM information_schema.COLUMNS
WHERE TABLE_SCHEMA = DATABASE()
  AND ((TABLE_NAME = 'calendar_events' AND COLUMN_NAME IN ('visibility', 'person_id', 'repeat_yearly'))
    OR (TABLE_NAME = 'events' AND COLUMN_NAME IN ('start_date', 'end_date', 'status')));   -- 6 dòng
```

Đếm lại `people`, `accounts`, `families`: phải bằng số đã ghi ở A1. `archived_members` chỉ được giảm đúng số `se_xoa`.

**Khi Backend mới đã chạy ổn**, chạy lại câu `UPDATE` trong migration 3 một lần nữa. Trong lúc chờ, mã cũ có thể đã ghi thêm mật khẩu băm vào kho lưu trữ.

## B. Biến môi trường

Không biến mới nào bắt buộc. Tài liệu chỉ ghi tên và ý nghĩa; giá trị thật giữ ở trang cấu hình của Render/Vercel.

### B1. Cần xem trước khi lên

| Biến | Mặc định | Tác dụng |
| --- | --- | --- |
| `TRUST_PROXY` | 1 | Số lớp proxy đứng trước Backend. Sai thì giới hạn lượt gọi tính nhầm người: hoặc cả nhà dùng chung một hạn mức, hoặc giả được địa chỉ. Kiểm bằng D1. (`middleware/clientAddress.js`) |
| `REMINDER_START_HOUR` | 7 | Giờ Việt Nam sớm nhất gửi nhắc lịch tự động, 0–23. Giá trị sai thì dùng 7. Nút chạy tay không theo giờ này. (`calendar/reminderSchedule.js`) |
| `DISABLE_RUNTIME_DDL` | false | `true`: Backend không tự tạo/sửa bảng khi đang chạy. Nên bật sau khi migration chạy xong. (`config/db.js`) |
| `MAX_IMAGE_UPLOAD_BYTES`, `MAX_POST_MEDIA_UPLOAD_BYTES` | 5,9 MB | **Đổi nghĩa:** chỉ hạ được giới hạn, không nâng được. Đang đặt 50 MB thì nay thành 5,9 MB. Có thể xóa. (`config/uploadLimits.js`) |
| `MEDIA_DB_MAX_BYTES` | 5,9 MB | Trần chung cho mỗi tệp. Chỉ đặt cao hơn khi DB thật sự nhận được dòng lớn hơn 6 MB |
| `PRIVATE_MEMORY_MAX_FILES`, `PRIVATE_MEMORY_MAX_MB` | 10 tệp, 20 MB | Mới. Hạn mức tệp đính kèm của kỷ niệm **riêng tư**, tính theo từng tài khoản. Số nguyên từ 1; giá trị sai thì dùng mặc định. Vượt thì trả 409 `PRIVATE_MEMORY_QUOTA`. Không đặt cũng chạy. (`member/privateMemoryQuota.service.js`) |
| `SEPAY_WEBHOOK_SECRET` | trống | Không mới, nhưng thiếu thì mọi thông báo chuyển tiền bị từ chối |
| `RESEND_API_KEY`, `RESEND_FROM` hoặc nhóm `SMTP_*` | trống | Không mới. Gửi mã quên mật khẩu, lời mời, nhắc lịch. Có Resend thì dùng Resend. Theo ghi chú trong repo, Render chặn cổng SMTP nên cần Resend |
| `JWT_SECRET` | không có | Không mới, bắt buộc. Thiếu thì Backend không khởi động |

### B2. Hạn mức lượt gọi (chỉ đặt khi mặc định không hợp)

| Biến | Mặc định | Áp cho |
| --- | --- | --- |
| `LOGIN_ACCOUNT_FAILURE_MAX` | 10 lần sai / 15 phút | Đăng nhập, tính theo email |
| `LOGIN_BURST_MAX` | 100 / 15 phút | Đăng nhập, tính theo địa chỉ máy |
| `FORGOT_PASSWORD_ACCOUNT_HOURLY_MAX` | 5 / giờ | Xin mã quên mật khẩu, mỗi email |
| `FORGOT_PASSWORD_ACCOUNT_DAILY_MAX` | 10 / ngày | Như trên |
| `INVITATION_CREATE_RATE_LIMIT_MAX` | 30 / giờ | Tạo lời mời |
| `CONTENT_CREATE_RATE_LIMIT_MAX` | 30 / 10 phút | Gửi bài viết, kỷ niệm |
| `COMMENT_CREATE_RATE_LIMIT_MAX` | 60 / 5 phút | Bình luận |
| `CHAT_SEND_RATE_LIMIT_MAX` | 120 / 5 phút | Gửi tin chat |
| `CHATBOT_RELATIONSHIP_RATE_LIMIT_MAX` | 120 / phút | Xem xưng hô trên cây |
| `SOCKET_RECHECK_MS` | 300000 (5 phút) | Khoảng cách giữa hai lần kiểm lại quyền của kết nối đang mở |
| `CHATBOT_PENDING_TTL_SECONDS` | 1800 (30 phút) | Thời gian trợ lý chờ người dùng trả lời câu hỏi lại |

Bộ đếm nằm trong bộ nhớ của một tiến trình: khởi động lại Backend là về 0, và chạy nhiều bản Backend thì mỗi bản đếm riêng.

Biến đã bỏ, xóa được: `CHATBOT_ACCENT_FIRST`, `MAX_MEMORY_MEDIA_UPLOAD_BYTES`. Frontend không có biến mới.
`Backend/.env.example` chưa liệt kê phần lớn biến ở B2.

## C. Thứ tự đưa mã lên

1. Backend trước, chờ `GET /api/health` trả lời.
2. Frontend ngay sau đó.
3. Người đang mở trang tải lại trang một lần.

Lý do phải lên sát nhau:

| Thay đổi | Frontend cũ + Backend mới | Frontend mới + Backend cũ |
| --- | --- | --- |
| Ảnh nội bộ cần token trên đường dẫn | **Ảnh trống** cho tới khi tải lại trang | Ảnh vẫn hiện |
| `GET /api/media/limits` | Không gọi | 404; vẫn gửi được tệp nhưng không báo trước "tệp quá lớn" |
| Thống kê, PDF sổ gia phả, nhập GEDCOM | Chưa có nút | Bấm vào báo lỗi 404 |
| Mã lỗi mới (`ACCOUNT_PENDING`, `AUTH_RATE_LIMITED`, `FILE_TOO_LARGE`, `MEDIA_FORBIDDEN`) | Hiện câu báo lỗi chung | Không phát sinh |
| Giờ hẹn mở kỷ niệm có đuôi `+07:00` | Đọc được (suy từ mã, chưa thử) | Đọc được (suy từ mã, chưa thử) |
| Lưu bố cục cây chỉ gửi vị trí | Vẫn lưu được | Vẫn lưu được: bản `main` đã nhận kiểu này |

Hai dòng cuối không buộc lên cùng lúc.

### Vercel

- `vercel.json` ở gốc và `Frontend/vercel.json` cùng nội dung. Sửa thì sửa cả hai. Chưa kiểm Vercel đang lấy file nào.
- `connect-src` thêm hai địa chỉ font của Google để ảnh xuất ra có đúng phông chữ.
- Quy tắc CSP vẫn ở chế độ **chỉ báo cáo**, chưa chặn gì. Đổi tên miền Backend thì phải sửa địa chỉ trong hai file này.

## D. Việc làm tay sau khi lên

**D1. Kiểm địa chỉ người gọi.** Đăng nhập admin, gọi `GET /api/admin/diagnostics/client-address`. `ip` phải là địa chỉ mạng của chính bạn.
Nếu ra địa chỉ nội bộ hoặc địa chỉ của proxy thì tăng `TRUST_PROXY` lên 1, khởi động lại, kiểm lại. So từ hai mạng khác nhau (wifi và 4G) phải ra hai địa chỉ khác nhau.

**D2. SePay.** Trong trang SePay, mẫu webhook phải gửi trường `transferType`. Backend chỉ nhận tiền khi giá trị là `in`; `out` thì bỏ qua; giá trị lạ trả 400; **không gửi trường này thì coi là tiền vào**.
Gửi thử một thông báo từ trang SePay.

**D3. Kiểm khóa bí mật còn sót trong lịch sử thanh toán.** Bản cũ lưu nguyên nội dung SePay gửi tới. Tìm:

```sql
SELECT id, status, created_at FROM payments
WHERE provider = 'sepay'
  AND LOWER(CAST(raw_response AS CHAR)) REGEXP '"[^"]*(secret|token|authorization|password|api[ _-]*key)[^"]*" *:';
```

Không có dòng nào thì xong. Có thì làm đúng thứ tự: đổi `SEPAY_WEBHOOK_SECRET` ở cả Render và SePay → sao lưu bảng `payments` → thay danh sách id rồi chạy:

```sql
UPDATE payments
SET raw_response = JSON_REMOVE(raw_response, '$.secret', '$.apiKey', '$.sepay_payload.secret', '$.sepay_payload.apiKey')
WHERE id IN (/* các id vừa tìm được */);
```

Chạy lại câu tìm. Còn dòng thì mở dòng đó xem tên trường rồi thêm đường dẫn tương ứng. Hai câu này **chưa chạy trên DB nào**, mới soát cú pháp bằng mắt; bốn đường dẫn lấy từ các trường mà bản cũ chấp nhận.

**D4. Tệp tải lên bỏ dở.** Chỉ xem báo cáo, không xóa:

```powershell
cd Backend
node scripts/media-orphans.js --days 30
```

Việc xóa cần thêm ba tham số và nên để một lần khác, sau khi đã sao lưu bảng `media_files`.

**D5.** Chạy lại câu `UPDATE` ở cuối mục A4.

## E. Thử nhanh sau khi lên

Cần ba tài khoản cùng một dòng họ (quản trị, quản lý, thành viên) và một điện thoại. Hỏng ở bước có dấu **(!)** thì quay lui.

| # | Vai | Làm | Phải thấy |
| --- | --- | --- | --- |
| 1 | Khách | Mở trang chủ | Trang hiện đủ, ảnh không trống |
| 2 | Khách | Chép đường dẫn một ảnh nội bộ, bỏ phần `?token=`, mở ở cửa sổ ẩn danh **(!)** | Không mở được |
| 3 | Khách | Bấm quên mật khẩu với email của mình | Nhận được mã |
| 4 | Thành viên | Đăng nhập **(!)** | Vào trang tổng quan |
| 5 | Thành viên | Mở cây, kéo, phóng to, tìm một người bằng chữ không dấu **(!)** | Cây mượt, tìm ra người |
| 6 | Thành viên | Bấm vào một người khác trên cây **(!)** | Không thấy số điện thoại, email, địa chỉ |
| 7 | Thành viên | Hỏi trợ lý "Bố tôi là ai?" và hỏi số điện thoại của một người | Câu đầu đúng; câu sau bị từ chối |
| 8 | Thành viên | Đăng một bài kèm ảnh chụp từ điện thoại | Báo chờ duyệt; ảnh hiện với chính mình |
| 9 | Thành viên | Đổi ảnh đại diện | Báo chờ duyệt |
| 10 | Quản lý | Duyệt bài ở bước 8 | Bài hiện với cả họ; thành viên có thông báo |
| 11 | Quản lý | Sửa một người trên cây, tải lại trang **(!)** | Thay đổi còn nguyên |
| 12 | Quản lý | Kéo một thẻ, chờ lưu, tải lại | Thẻ ở đúng chỗ mới |
| 13 | Quản lý | Mở lịch, tạo một sự kiện chung **(!)** | Lịch mở được, thành viên thấy sự kiện |
| 14 | Quản lý | Xuất cây ra PDF, tải sổ gia phả PDF | Hai tệp mở được, chữ có dấu đúng |
| 15 | Quản lý | Mở trang Thống kê | Có số liệu |
| 16 | Quản lý | Nhập GEDCOM, dừng ở bước xem trước | Hiện danh sách người, chưa ghi gì |
| 17 | Quản lý | Tạo một lời mời gửi cho email thử | Thư tới, đường dẫn mở được |
| 18 | Quản trị | Mở danh sách tài khoản, bài viết, gói cước | Không lỗi |
| 19 | Quản trị | Gọi D1 | Đúng địa chỉ của mình |

Theo dõi nhật ký Render trong 24 giờ đầu. Sáng hôm sau, sau 7 giờ, kiểm xem nhắc lịch có gửi.

### Quay lui

1. Đưa **cả hai** Backend và Frontend về bản trước (Render và Vercel đều có danh sách bản cũ). Chỉ lùi Backend thì các trang mới báo lỗi 404.
2. **Không cần gỡ migration.** Bảng, cột và chỉ mục chỉ được thêm vào; mã cũ vẫn chạy được (suy từ mã, chưa thử).
3. Kho lưu trữ thiếu dòng cần dùng: lấy riêng bảng `archived_members` từ bản sao lưu. Không nạp đè cả DB, vì sẽ mất dữ liệu người dùng vừa nhập.
4. Sau khi lùi, mã cũ lại ghi mật khẩu băm vào kho lưu trữ. Khi lên lại bản mới thì chạy lại câu `UPDATE` của migration 3.

## F. Người dùng sẽ thấy gì khác

Dùng đoạn này để báo cho dòng họ. Mỗi ý đã đối chiếu với mã.

### Mọi người

- **Có trang Thống kê** của dòng họ: số người, số đời, độ tuổi, tuổi thọ, quê quán, tháng có nhiều sinh nhật và giỗ.
- **Tải được sổ gia phả thành PDF**, và **xuất cây ra PDF** đúng khổ A4, A3, A2. Cây lớn chia thành nhiều tờ kèm một tờ hướng dẫn ghép. Đang xuất thì bấm hủy được.
- **Ảnh tự thu nhỏ trước khi gửi.** Mỗi tệp tối đa 5,9 MB, ảnh đại diện 5 MB. Tệp quá lớn được báo ngay khi chọn. Video dài từ điện thoại thường vượt mức này.
- **Đường dẫn ảnh gửi ra ngoài không còn mở được.** Phải đăng nhập và có quyền xem.
- **Tìm người gõ không dấu cũng ra**, kể cả chữ Đ ("dinh" ra "Đinh").
- Tải lại cây thì vẫn ở đúng chỗ đang xem.
- **Danh sách "Hồ sơ cần bổ sung"** trên cây cho biết ai còn thiếu ngày sinh, ngày giỗ, cha mẹ, quê quán hoặc ảnh. Quản lý bấm vào để điền; thành viên xem rồi báo quản lý.
- **Nhắc lịch gửi từ 7 giờ sáng**, không còn gửi lúc nửa đêm.
- Sai mật khẩu 10 lần thì tài khoản bị khóa đăng nhập 15 phút. Đặt lại mật khẩu thì vào được ngay.
- Mỗi email xin được tối đa 5 mã quên mật khẩu một giờ, 10 mã một ngày.
- Trợ lý không chắc tên thì hỏi "có phải bạn hỏi …?" thay vì tự đoán.

### Thành viên

- Đổi ảnh đại diện hoặc phần giới thiệu thì phải chờ quản lý duyệt.
- Bài viết, kỷ niệm, hồ sơ được duyệt hay bị từ chối đều có thông báo lưu lại, mở máy sau vẫn thấy.
- Tài khoản chưa được duyệt sẽ được đưa tới trang chờ duyệt.
- Kỷ niệm đổi sang riêng tư thì người từng được chọn không xem được nữa. Kỷ niệm hẹn giờ mở đúng giờ Việt Nam.
- **Kỷ niệm "Chỉ mình tôi" nay đúng là chỉ mình bạn đọc được**: quản lý và quản trị viên không xem được nội dung, không tải được tệp. Vì vậy kỷ niệm riêng tư được lưu ngay, không chờ duyệt; đổi sang "Cả dòng họ" thì mới vào hàng chờ duyệt.
- Kỷ niệm riêng tư có hạn mức: mỗi tài khoản tối đa 10 tệp đính kèm, tổng 20 MB. Khi chọn "Chỉ mình tôi", form hiện mức đã dùng; hết chỗ thì được báo rõ.
- Đã chuyển sang họ khác thì không sửa, xóa được bài và kỷ niệm ở họ cũ.
- Việc đã xác nhận xong thì không kéo ngược về "đang làm" được.

### Quản lý

- **Nhập được tệp GEDCOM** (tệp gia phả từ phần mềm khác): xem trước, xử lý người trùng, rồi mới ghi.
- Xác nhận hoàn thành được **mọi** việc trong họ, không chỉ việc mình giao.
- **Không còn đọc được kỷ niệm riêng tư của thành viên** (trước đây đọc được). Trang Duyệt chờ, thẻ Kỷ niệm, có thêm bảng nhỏ cho biết mỗi thành viên đã dùng bao nhiêu tệp và MB cho kỷ niệm riêng tư; không có nội dung hay tên tệp.
- Hết chỗ trong gói cước thì không duyệt, mời hay thêm được người nữa, kể cả khi hai người bấm cùng lúc.
- Khoản đóng quỹ đã duyệt rồi thì bấm duyệt lại báo "Không tìm thấy khoản đóng góp đang chờ duyệt".
- Duyệt tài khoản giữ nguyên vai trò đang có, không hạ quản lý xuống thành viên.
- Tiền **chuyển đi** từ tài khoản ngân hàng không còn làm gói cước tự kích hoạt.
