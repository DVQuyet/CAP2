# Việc chưa làm — CAP2 (Gia Phả Việt)

Bản lọc mới nhất: [VIEC_CON_MO.md](VIEC_CON_MO.md); hướng dẫn triển khai: [TRIEN_KHAI_2026_12.md](TRIEN_KHAI_2026_12.md).

Cập nhật 26/12/2026, đối chiếu đợt mới ở commit `96835e2`. Lộ trình dài hạn: `KE_HOACH_TONG_THE.md` (Giai đoạn 0–3 xong phần mã, xem Đợt 16–17). Đây là **danh sách duy nhất** các việc còn mở; gộp từ
`nhat-ky/CAI_THIEN_HE_THONG.md` (mục "Chưa làm"), `nhat-ky/TOI_UU_AI_VA_GIA_PHA.md` (mục 2–6) và `nhat-ky/TIEP_TUC_AI_TRA_LOI.md` (mục "Chờ nhóm quyết định").
Các file đó giữ làm nhật ký; việc mới thêm vào đây.

Ký hiệu công sức: **S** < 2 giờ · **M** nửa ngày–1 ngày · **L** nhiều ngày. Cột "Ai làm" gợi ý chia việc khi chạy nhiều agent.

## Tổng hợp 26/12/2026 – lưu ý triển khai và việc cần người quyết (nhánh tích hợp `d2612-gop`, chưa đẩy)

Chi tiết từng phần nằm ở các mục "Lượt 26/12/2026" bên dưới. Mục này gom những gì người triển khai và người quyết định cần đọc trước.

### Thứ tự triển khai

1. Sao lưu DB, rồi chạy `npm run migrate` **trước** khi đưa mã mới lên. Migration mới: `2026_12_26_archived_members_account_json.sql` (bỏ mật khẩu băm khỏi kho lưu trữ), `2026_12_26_archived_members_unique_account.sql` (**xóa dòng lưu trữ trùng**, sao lưu bảng `archived_members` trước), `2026_12_26_calendar_runtime_schema.sql` (cột và chỉ mục mà module lịch trước đây tự ALTER lúc chạy; thiếu thì mở lịch báo 500). `2026_12_02_gedcom_imports.sql` nếu môi trường chưa chạy. Chưa migration nào trong ba file 26/12 được chạy trên DB thật.
2. Nếu `archived_members_account_json` đã chạy từ trước khi mã mới lên: chạy lại câu `UPDATE` trong file đó một lần (mã cũ có thể đã ghi thêm mật khẩu băm trong khoảng giữa).
3. Backend và Frontend lên **cùng lúc**: ảnh nội bộ nay cần token trên URL, Frontend cũ không gắn token nên ảnh sẽ trống.
4. Sau khi lên: gọi `GET /api/admin/diagnostics/client-address` (admin) để kiểm `TRUST_PROXY` đúng số lớp proxy; sai thì giới hạn lượt gọi theo IP tính nhầm.
5. Nhắc lịch nền chỉ gửi từ 7h sáng giờ Việt Nam (`REMINDER_START_HOUR`, 0–23). Giữ nguyên `time_zone` của DB khi triển khai. Kiểm phiên bản Node trên máy chủ có đủ ICU (múi giờ `Asia/Ho_Chi_Minh`).

### Cần người quyết

| Việc | Hiện trạng |
| --- | --- |
| Tệp tải lên lớn hơn khoảng 6 MB | **Đã chốt 26/12:** ảnh tự thu nhỏ ở trình duyệt trước khi tải; mọi tệp tối đa 5,9 MB, báo trước khi gửi; không thêm nơi lưu trữ mới, video và ghi âm vẫn lưu trong DB. Chi tiết ở mục "tải tệp, lượt 2" |
| Thành viên có mã sửa giới hạn ghi đè được bố cục, kiểu cây của cả họ | Test đang khóa hành vi này; chốt có cho phép không |
| Đăng ký vẫn trả "Email đã tồn tại!" | Lộ email nào đã có tài khoản; đổi thì phải đổi luồng đăng ký |
| Khóa đăng nhập theo email | Kẻ xấu có thể khóa nạn nhân 15 phút (đặt lại mật khẩu thì mở); chưa có giới hạn chung theo IP; bộ đếm nằm trong bộ nhớ, khởi động lại là mất |
| Đổi email đăng nhập không hỏi mật khẩu | **Đã sửa 26/12** (nhánh `d2612c-qd-taikhoan`, cách (a): hỏi mật khẩu hiện tại, thu hồi phiên khác, thông báo trong ứng dụng). Còn: gửi thư báo về email cũ; xác minh email mới (chưa có cờ xác minh ở `accounts`, cần migration) |
| Đăng nhập Google/Facebook tự gắn vào tài khoản có email chưa xác minh | **Đã sửa 26/12** (nhánh `d2612c-qd-taikhoan`): lần đầu gắn thì vô hiệu mật khẩu cũ và thu hồi token; chỉ tin email Google đã xác minh; Facebook không tự gắn vào tài khoản có sẵn. Xem `SOAT_BAO_MAT_2026_12_26.md` mục P2 |
| Facebook không còn tự gắn vào tài khoản có sẵn theo email (`auth/socialLinkSafety.js`) | **Cần chốt**: giữ như vậy (an toàn nhất), hay làm lối "liên kết Facebook" từ trang hồ sơ sau khi đã đăng nhập. Người đã đăng ký bằng mật khẩu nay bấm Facebook lần đầu sẽ thấy lỗi `SOCIAL_EMAIL_UNVERIFIED` |
| Google gắn lần đầu không gỡ liên kết Facebook đã có trên tài khoản | Nếu Facebook từng trả email chưa xác minh thì liên kết cũ đó vẫn vào được. Chọn: gỡ mọi liên kết khác khi gắn lần đầu (người dùng thật mất lối Facebook), hoặc giữ |
| Chưa cấu hình gửi thư thì link mời trả thẳng cho người mời | Người mời đặt được mật khẩu cho tài khoản đang chờ có email đó. Chọn: (a) chỉ trả link khi email chưa có tài khoản, hoặc khi không phải bản thật; (b) bắt cấu hình gửi thư; (c) tài khoản đã có phải xác nhận bằng mật khẩu hoặc mã |

Đã chốt 26/12/2026:

- Sinh nhật 29/02 ở năm thường tính 28/02 (theo lịch); trợ lý đã sửa ở nhánh `d2612c-chat-5`.
- Nhật ký LLM tiếp tục lưu câu hỏi (số điện thoại, email đã che; địa chỉ gõ tự do không che được).

### Chưa kiểm được trong đợt này

MySQL thật (mới thử TiDB `cap2_test`), Groq thật (chỉ LLM giả), gửi email thật, SePay thật (webhook đơn đã hủy nay trả 200 và ghi nhận chuyển khoản; schema chỉ kiểm trường văn bản), Safari/iOS và Firefox (xuất ảnh, phát video, ghi âm), in giấy, realtime hai người cùng sửa cây, dữ liệu bản thật (số tệp cũ không ghi dòng họ).

### Nợ kỹ thuật lớn còn lại

- `Backend/src` còn khoảng 60 chỗ ALTER/CREATE TABLE lúc chạy ở các module auth, billing, chatbot, genealogy, invitations, manager, member, site-content, shared/utils (trái CLAUDE.md). Module lịch đã bỏ; `manager/event.service.js` có thể bỏ ngay vì migration lịch đã phủ.
- Xuất cây: đã có PDF và in ghép nhiều tờ (mục "Xuất ảnh cây"); còn thiếu kiểu xếp gọn riêng cho bản in của cây rất rộng.

## Lượt 26/12/2026 tối – backend đợt 2 (nhánh `d2612c-be-g`)

Đã sửa, mỗi lỗi một commit có test đỏ với mã cũ, xem `git log --no-merges d2612c-be-g`: phần còn mở của các lượt `d2612c-be-f`, `d2612c-thanh-vien`,
`d2612c-cx-payfix`; các mục P4–P8 của `SOAT_BAO_MAT_2026_12_26.md`; mục 3.2, 3.3, 4.1 và hạn lời mời của `SOAT_CSDL_2026_12_26.md`; link thông báo quỹ, ảnh chuyển khoản
trong danh sách giao dịch, khung hỏi nhanh ở trang chính. SQL mới đã thử trên TiDB `cap2_test` trong transaction rồi ROLLBACK (trừ module ghi âm).

**Triển khai**

- Migration mới: `2026_12_26_password_reset_failed_attempts.sql` (thêm cột nếu thiếu, chạy lại được, không sửa dữ liệu). Chưa chạy trên DB nào.
- Đổi mật khẩu nay chỉ nhận mật khẩu đã băm. Đăng nhập vốn không nhận bản rõ, nên tài khoản cũ còn lưu bản rõ (nếu có) phải dùng "Quên mật khẩu".
  Kiểm trước khi lên, câu này chỉ đọc và không in mật khẩu: `SELECT id FROM accounts WHERE password IS NOT NULL AND password NOT LIKE '$2%';`.
  Có dòng nào thì sao lưu, báo chủ tài khoản, rồi admin đặt mật khẩu mới hoặc để họ dùng "Quên mật khẩu". Không tự băm hàng loạt: bản rõ có thể đã lộ.
- Người chuyển họ trước bản này vẫn thấy thông báo của họ cũ: DB cũ không ghi ngày chuyển.
- Thông báo "Đợt thu mới" đã gửi trước đây vẫn mang link cũ, thành viên bấm vào vẫn về cây (sửa được ở `NotificationBell.jsx`).

**Frontend cần sửa theo**

| Việc | Công sức |
| --- | --- |
| ✅ Frontend đã gửi `review_version` khi duyệt và từ chối bài, hồ sơ, kỷ niệm. Gặp 409 `CONTENT_CHANGED` thì báo và tải lại danh sách. Backend hiện chỉ so phiên bản khi duyệt. | S |
| ✅ Trạng thái thanh toán đã có câu riêng cho `reconciliation.reason` = `ambiguous_transfer` và `api_error` | S |
| ✅ `CompleteProfile.jsx` báo lỗi tại ô ngày sinh và chặn gửi khi ngày không hợp lệ. Để trống vẫn gửi `null`. | S |
| Khung hỏi nhanh ở trang chính: chưa có nút chọn khi trợ lý hỏi lại hoặc đưa bản nháp sự kiện (gõ số thứ tự vẫn được); có thể thay bằng nút mở trợ lý nổi | S |
| ✅ Đã giới hạn số điện thoại 20 ký tự và tên dòng họ 200. Loại chi quỹ chỉ chọn từ danh sách cố định, mọi giá trị đều dưới 100 ký tự. | S |

**Còn mở**

| Việc | Công sức |
| --- | --- |
| Đăng nhập mạng xã hội không dùng `state` (P3). Phải làm cùng Frontend, vì `/auth/callback` vẫn nhận mã và token từ URL; cần thử với Google/Facebook thật | M |
| ✅ `chatbot/viewerPerson.js` (nhánh `d2612c-be-an-toan`): liên kết `account_people` tới người đã lưu trữ hoặc bị ẩn với vai trò của tài khoản thì không dùng làm người hỏi, giống phần `me` | S |
| ✅ `withoutHiddenPeople` và `ensureArchivedMembersTable` nhận kết nối người gọi đang giữ (`/api/me`, xóa kho lưu trữ, lưu trữ từ trang admin). Còn mở: `ensureAccountPeopleTable` và `listContextPeople` ở `me.repository.js` vẫn đi qua pool; bản `ensureArchivedMembersTable` riêng trong `auth.controller.js` chưa gộp | S |
| Admin "xóa ảnh" ở thư viện xóa cả bài; admin xóa bài không báo realtime; sửa hoặc lưu trữ thành viên từ màn quản lý không phát `tree_updated` | S |
| Admin đổi được mật khẩu và email của admin khác; `GET /api/admin/members` trả mọi cột của bảng `people` | S |
| Email giao việc dùng đường dẫn tương đối nên bấm từ thư không mở được | S |
| Soát quyền 26/12 (`private-usage`, duyệt lịch, đổi email): không thấy lỗ. Đã sửa: admin duyệt/từ chối lịch có nêu `clan_id` thì sự kiện phải thuộc họ đó. Còn mở: admin gọi `GET /api/calendar/events/pending` không nêu `clan_id` vẫn nhận danh sách của họ mặc định (`resolveClanIdFor`); muốn bắt buộc nêu họ thì phải sửa cùng Frontend | S |
| Tên người bị ẩn còn hiện với thành viên trong sổ quỹ (`fundTransactions.repository.js`) | S |
| Khoản chi không ghi ngày dùng giờ của máy Node, lệch khi khác múi giờ DB | S |

## Lượt 26/12/2026 tối – soát cơ sở dữ liệu (nhánh `d2612c-cx-db`)

Chi tiết, cách sửa và các bước trước khi bật `DISABLE_RUNTIME_DDL=true`: `docs/SOAT_CSDL_2026_12_26.md`. Có migration mới
`2026_12_26_bo_sung_cot_va_chi_muc.sql` (chỉ thêm 2 cột, 9 chỉ mục), chưa chạy trên DB nào. Còn mở, làm trước: `RUN_MIGRATIONS_ON_START` không
chạy file `.sql` (**S**). Sửa bài chỉ có ảnh, cột `failed_attempts` và giới hạn nhập dài hơn cột đã sửa ở nhánh `d2612c-be-g`.

## Lượt 26/12/2026 tối – bản in xếp gọn (nhánh `d2612c-in-gon`)

Hộp "Xuất cây gia phả" còn hai lựa chọn trong **Bố cục in**. Bố cục là hàm thuần ở `features/tree/model/export/` (`foldPlan.js`, `rectPack.js`…), phần vẽ ở `utils/tree-editor/treeExportPrint.js`.

- **Như trên cây**: giữ nguyên cách in ghép cũ. Tấm ghép quá dài thì hộp gợi ý chuyển sang "Gập theo nhánh".
- **Gập theo nhánh**: mỗi nhánh là một khối có số, nằm trọn trong một tờ, không phải cắt dán; thẻ cụt ghi "→ khối N, tờ M". Từ hai tờ trở lên có thêm một tờ mục lục.
- PDF gập theo nhánh có chữ thật, nét vẽ vector, không thêm thư viện. Tên có chữ ngoài bộ chữ nhúng (Hán, Nôm) thì PDF chuyển sang trang ảnh và có câu báo.

Số đo (trang xem thử, Chromium, cây mẫu; số tờ chưa tính tờ mục lục; thời gian đo lúc máy đang nặng tải):

| Cây | Bố cục | Số tờ | Treo cạnh nhau (cm) | Cỡ tên | Tệp PDF | Thời gian |
| --- | --- | --- | --- | --- | --- | --- |
| 400 người | Như trên cây, A3 | 26 | 846 × 19 | 6,4pt | 7,0 MB | 44,5 s |
| 400 người | Gập, A3 | 3 | 89 × 42 | 6,6pt | 140 KB | 0,5 s |
| 400 người | Gập, A2 | 2 | 59 × 84 | 6pt | 135 KB | 0,6 s |
| 1.000 người | Như trên cây, A3 | 59 | 1.991 × 21 | – | – | – |
| 1.000 người | Gập, A3 | 6 | 119 × 84 | 6pt | 240 KB | 0,9 s |
| 1.000 người | Gập, A2 | 4 | 119 × 84 | 6pt | 228 KB | 0,7 s |

Phông `assets/fonts/NotoSansPrint-{Regular,Bold}.ttf` (khoảng 50 KB mỗi tệp, giấy phép `OFL.txt`) cắt từ `Backend/assets/fonts`. Cần thêm ký tự thì chạy lại, `$w` là `Regular` rồi `Bold`:

```
python -m fontTools.subset Backend/assets/fonts/NotoSans-$w.ttf --unicodes="U+0020-007E,U+00A0-024F,U+0300-0303,U+0306,U+0309,U+031B,U+0323,U+1EA0-1EF9,U+2010-2015,U+2018-201E,U+2020-2022,U+2026,U+2030,U+2039,U+203A,U+20AB,U+2116,U+2122" --layout-features='' --no-hinting --name-IDs='*' --output-file=Frontend/src/features/tree/assets/fonts/NotoSansPrint-$w.ttf
```

| Việc còn mở | Công sức |
| --- | --- |
| Chưa in ra giấy; chưa thử Safari/iOS, Firefox; PDF chưa mở bằng Acrobat (mới xem qua PyMuPDF) | S |
| Khối gập còn nhiều chỗ trống và đường nối ngang dài khi một nhánh rộng treo ở thanh bên; tờ đầu khổ A2 thưa nhất. Nên xếp lại thứ tự con trong khối hoặc tách khối theo diện tích trống | M |
| Khối của nhánh sau có thể nằm ở tờ trước (khối 9 ở tờ 2 tiếp từ khối 11). 1.000 người trên A3 có 34 khối nên phải lần số nhiều; nên ưu tiên đặt khối con cạnh khối cha | M |
| Tên 6pt thì năm sinh, năm mất chỉ khoảng 5pt; người lớn tuổi khó đọc. Chọn 8pt thì 1.000 người thành 9 tờ A3 | S |
| Bố cục gập theo nhánh không có ảnh chân dung | M |
| PDF chưa có mục lục bấm được (bookmark) | S |

## Lượt 26/12/2026 tối – gộp Danh sách phả hệ vào Sổ gia phả

Đã thay lựa chọn Danh sách bằng liên kết Sổ gia phả theo vai trò. Người dùng cần chọn lại nhánh trong Sổ vì trang chưa đọc nhánh từ URL. PDF máy chủ dùng khổ A4 cố định, không có tùy chọn cỡ chữ hay xuất PNG như trước.

## Lượt 26/12/2026 tối – sửa theo soát mã đợt 5 (nhánh `d2612c-sua-s5`)

Đã sửa các số 1 (phần tệp), 2, 3, 4, 6, 7, 17, 18 của báo cáo soát mã đợt 5; không có migration. Test chạy trên DB giả và SQLite, chưa chạy trên TiDB/MySQL thật.
Người triển khai: `scripts/media-orphans.js --confirm` nay nhận **mã** in ở cuối báo cáo, không nhận số lượng.

**Còn mở**

| Việc | Công sức |
| --- | --- |
| `tree_updated` phát `person_id` và tọa độ mọi thẻ cho cả phòng dòng họ, gồm cả người bị ẩn (chỉ có id, không có tên) | S |
| Khóa sửa tạm vẫn bao gồm người đã vào kho lưu trữ nếu cùng khoảng đời (cây không hiện người này nhưng gọi thẳng API thì sửa được) | S |
| Chuyển họ không xóa dòng trong `member_tree_edit_keys`: khóa bị từ chối khi ở họ khác, nhưng quay lại họ cũ trong vòng 1 giờ thì dùng tiếp được | S |
| Thành viên hết hạn khóa giữa lúc sửa vẫn còn hiện "đang sửa" đến khi đóng form hoặc ngắt kết nối | S |
| `socketAuth.findSocketContext` không sắp theo `ac.id`: tài khoản chưa gắn hồ sơ mà có nhiều liên kết có thể vào phòng họ khác với họ mà API chọn | S |
| Dọn tệp bỏ dở: URL nằm trong cột chữ không có khóa ngoại nên vẫn hở trong lúc quét; nên chạy lúc ít người dùng | S |
| Chạy `tests-integration` (bố cục cây, quyền xem tệp, socket) trên `cap2_test` cho các câu SQL vừa đổi | S |

## Lượt 26/12/2026 – sửa lỗi backend còn tồn (nhánh `d2612c-be-f`)

Đã sửa, xem `git log 525e5c0..d2612c-be-f`: duyệt giữ vai trò; giới hạn gói đếm trong khóa (duyệt, thêm người, chuyển họ, lời mời, GEDCOM); admin thiếu `clan_id` trả 400; cấp khóa sửa cây trong một transaction; quản lý hoàn thành được mọi việc trong họ; gia đình ẩn không lộ loại quan hệ; phản hồi sửa người không trả email đăng nhập; lưu thông báo kết quả duyệt; dò mã đặt lại mật khẩu bằng nhiều yêu cầu cùng lúc. Không có migration. Test SQL thật: `tests-integration/capacity-approval.test.js`.

**Cần người quyết**

| Việc | Hiện trạng |
| --- | --- |
| Member có khóa sửa ghi đè bố cục, kiểu cây của cả họ | Chưa đổi, test `genealogy.editKeyScope.test.js` đang khóa hành vi này |
| Đăng ký công khai; admin tạo hoặc kích hoạt tài khoản ở màn Tài khoản | Không kiểm giới hạn gói. Người chờ duyệt, bị từ chối vẫn tính vào số người |
| `POST /api/member/reminders` | Member nào cũng thêm được dòng `events` cho cả họ |
| Đăng ký không xác minh email (đổi email và ghép Google/Facebook đã sửa 26/12, xem `SOAT_BAO_MAT_2026_12_26.md` P1, P2) | Vẫn đăng ký trước được bằng email của người khác; chủ email lấy lại bằng "Quên mật khẩu" hoặc đăng nhập Google |

**Còn mở**

| Việc | Công sức |
| --- | --- |
| Admin bấm "không trùng" ở dòng họ không phải họ đầu tiên thì 404 vì Frontend không gửi `clan_id` | S |
| Frontend chưa có câu riêng cho `PERSON_LIMIT_REACHED` ở bước ghi GEDCOM (bước xem trước đã có cảnh báo) | S |

## Lượt 26/12/2026 tối – module thành viên (nhánh `d2612c-thanh-vien`)

Đã sửa trong `Backend/src/modules/{member,me,clan}`, xem `git log d2612c-thanh-vien`: người đã chuyển họ còn quyền ở họ cũ; người đọc kỷ niệm còn quyền sau khi đổi sang riêng tư; giờ hẹn kỷ niệm tính theo giờ Việt Nam; quan hệ ẩn lộ ở hồ sơ; lưu tin nhắn trợ lý lỗi vẫn báo thành công; quản lý mới đăng ký thiếu liên kết dòng họ. Không có migration. Đã chạy SQL mới trên TiDB `cap2_test` trong transaction rồi ROLLBACK.

Giờ hẹn đã lưu trước đây là giờ Việt Nam do giao diện gửi, nên không cần đổi dữ liệu cũ.

**Cần người quyết**

| Việc | Hiện trạng |
| --- | --- |
| Quản lý và admin xem được kỷ niệm riêng tư đã duyệt của thành viên | **Đã quyết 26/12 và đã sửa** (nhánh `d2612c-qd-kyniem`): chặn đọc với quản lý và admin, riêng tư không qua duyệt, hạn mức 10 tệp / 20 MB mỗi tài khoản, quản lý chỉ xem mức dùng. Không có migration. Còn mở: xem bảng dưới |

**Còn mở sau quyết định kỷ niệm riêng tư (26/12)**

| Việc | Cỡ |
| --- | --- |
| ✅ Tạo kỷ niệm riêng tư bị từ chối vì hạn mức thì xóa tệp vừa tải (`media/unusedUpload.js`): đúng người gọi, tải trong 1 giờ, chưa bảng nào trong `SOURCES` dùng. Tệp không đủ điều kiện vẫn nằm lại, dọn bằng `scripts/media-orphans.js`. Nơi dùng ngoài `SOURCES` (URL trong cột chữ của bảng khác) không được xét | S |
| ✅ Hạn mức kiểm trong chính transaction ghi, sau `SELECT ... FOR UPDATE` trên dòng tài khoản (tạo và đổi sang riêng tư). Chưa thử trên TiDB thật với hai yêu cầu song song | S |
| Kỷ niệm riêng tư không ai gỡ được ngoài chủ: admin cũng không xóa được từng kỷ niệm. Cần chốt cách xử lý khi tài khoản bị xóa hoặc có khiếu nại | Cần quyết |
| Kỷ niệm "người được chọn" (`selected`): quản lý và admin vẫn đọc được vì phải duyệt. Quyết định 26/12 chỉ nói về riêng tư | Cần quyết |
| Chưa thử trên trình duyệt và trên TiDB: mới chạy test đơn vị (SQL thật trên SQLite trong bộ nhớ) | S |
| Người đã bị gỡ khỏi họ gọi `PUT /api/me/profile` có thể vào lại họ cũ qua lời mời đã nhận trước đây (`findInviteClan`) | Suy từ mã, chưa tái hiện. Cần chốt lời mời đã dùng còn giá trị hay không |

**Còn mở**

| Việc | Công sức |
| --- | --- |
| `chatbot/chatbotContext.js` (`recentMemories`) đọc kỷ niệm đã duyệt mà không lọc `scheduled_publish_at`: kỷ niệm chưa tới giờ có thể vào ngữ cảnh trợ lý. Thêm điều kiện với `VIETNAM_NOW_SQL` | S |
| Việc cũ không xác định được dòng họ (việc, sự kiện, người giao đều thiếu) nay không hiện với thành viên | S |

## Lượt 26/12/2026 – trợ lý: lỗi lộ dữ liệu và câu hỏi quan hệ (nhánh `d2612c-chat-5`)

Đã sửa ba lỗi lộ dữ liệu, mỗi lỗi có test tái hiện:

- Trợ lý đọc ra lịch gắn với người đang ẩn trên cây. Nay dùng lại bộ lọc của module lịch (`visibleCalendarEvents.js`).
- Hồ sơ gắn tài khoản chưa duyệt vẫn có trong câu trả lời. Nay dùng đúng điều kiện của truy vấn cây (`clanGraphRows.js`).
- Lịch sử chat cũ vẫn hiện quan hệ sau khi quan hệ đó chuyển sang "chỉ quản lý thấy". Nay lọc lại theo quyền lúc đọc (`hiddenRelations.js`).

Đã làm thêm: tên chỉ gần giống thì hỏi "có phải bạn hỏi …?"; hết chặn nhầm câu có chữ "dữ liệu", "bỏ qua hướng dẫn"; xưng hô trên cây có hạn mức
riêng 120 lượt/phút; "Ai chưa có con", "Năm nay là năm con gì"; cách nhau mấy đời, ai vai trên, bên nội hay ngoại, thuộc chi nào, thông gia, chị em dâu,
cọc chèo, đích tôn, "con tôi gọi chú Nam là gì" (`intents/kinFacts.js`, `branch.js`, `kinGroup.js`, `assumedKin.js`, `rephrase.js`).

| Việc còn mở | Công sức |
| --- | --- |
| Nhóm xem lại: "cháu đích tôn" đang trả con trai trưởng của con trai trưởng (theo kho phong tục), có nhà gọi cháu nội trai đầu tiên | S |
| Nhóm xem lại: "ai vai trên" xét theo đời rồi theo thứ bậc của cha mẹ, không theo tuổi | S |
| Gia phả chưa có mục ghi trưởng họ, trưởng chi nên trợ lý chỉ nói là chưa có. Chi lấy từ cột `people.branch`, dòng họ chưa nhập thì trợ lý nói chưa ghi | M |
| Tin cũ bị ẩn theo tên và id đã lưu. Câu trả lời cũ chỉ nhắc "ông ấy", không có tên và không có metadata, thì không nhận ra được | S |
| Tiêu đề hội thoại (`conversations.title`) lấy từ câu hỏi đầu, có thể chứa tên người nay đã ẩn. Hiện chưa API nào trả ra; nếu làm danh sách hội thoại thì phải lọc | S |
| Câu hỏi lại đang chờ chọn (giữ vài phút) không lọc lại nếu quyền đổi đúng lúc đó | S |
| `features/tree/model/viewerKinship.js` vẫn nghỉ cố định 60 giây khi gặp 429 và chú thích còn ghi "hạn mức dùng chung"; nên đọc `retryAfterSec` | S |
| "Vợ con tôi gọi bác Đại là gì?" chưa hiểu | S |

## Lượt 26/12/2026 tối – lỗi các trang quỹ, gói, kỷ niệm, bài viết

Nhánh `d2612c-fe-fix`, chỉ sửa giao diện. Các lỗi đã sửa xem trong lịch sử commit của nhánh.

**Cần backend:**

| Việc | Công sức |
| --- | --- |
| `GET /api/manager/fund/transactions` chưa trả `evidence_media_id` và `manager_note` của khoản đóng, nên quản lý không thấy ảnh bill và ghi chú khi mở từ nhật ký quỹ | S |
| Chưa có API duyệt hoặc từ chối khoản chi (`event_costs`). `POST /api/manager/fund/approve` chỉ cập nhật khoản đóng, nên giao diện đang ghi "Chưa duyệt được khoản chi tại đây" | M |
| `billingPlan.service.js` từ chối `billing_cycle: lifetime` khi admin sửa gói trọn đời | S |
| `ai/ai.repository.js` và `shared/utils/mediaReferences.js` so `scheduled_publish_at <= NOW()` theo giờ DB, kỉ niệm hẹn giờ hiện sai giờ khi DB chạy UTC | S |
| `manager/memoryModeration.service.js` trả `scheduled_publish_at` không kèm `+07:00` như các API kỉ niệm khác | S |
| Cột lấy theo `NOW()` (ví dụ `family_memories.created_at`) hiện sớm 7 giờ trên `cap2_test`. Chưa kiểm trên DB thật | S |
| API kỉ niệm và bảng tin không nhận `?clan_id` cho admin; API ghi của quỹ cũng vậy. Admin chưa thuộc dòng họ nào mới chỉ thấy lời hướng dẫn, chưa chọn được dòng họ | M |
| "Lời mời không hợp lệ." và "Tài khoản chưa thuộc dòng họ nào" chưa có mã lỗi (`code`) nên bản tiếng Anh vẫn hiện tiếng Việt | S |
| Thông báo lưu sẵn câu tiếng Việt, bản tiếng Anh hiện y nguyên. Cần trả thêm loại và tham số để giao diện dịch | M |

**Giao diện, còn mở:**

- `GET/POST /api/member/chat` (`memberChat.controller.js`) không còn giao diện nào gọi: ô "Trợ lý AI" ở `/user/dashboard` nay chỉ gợi ý câu hỏi và mở trợ lý nổi. Cần quyết: gỡ route, controller, schema và test, hay giữ lại. **S**
- Nút mở trang trùng tên ở `ManagerGenealogy.jsx` chưa gắn `?clan_id=`; trang `/manager/duplicates` đã nhận tham số này. **S**
- `features/tree/model/gedcomImport.js` chưa hiện câu riêng khi máy chủ trả 409 `PERSON_LIMIT_REACHED`. **S**
- Chữ "kỷ niệm" ở phần quản trị, trang giới thiệu và câu trả lời của máy chủ chưa đổi về "kỉ niệm". **S**
- Câu báo hết giới hạn gói ở bản tiếng Anh vẫn ghi tên gói tiếng Việt ("The Miễn phí plan…"). Hàm dịch tên gói đang nằm riêng trong `features/billing-payment`. **S**
- Ô hẹn giờ của kỉ niệm dùng ô ngày giờ của trình duyệt nên máy để tiếng Anh hiện `mm/dd/yyyy`. **S**

## Lượt 26/12/2026 tối – thanh toán, gói dịch vụ, quỹ (nhánh `d2612c-cx-payfix`)

Đã làm (chỉ sửa lỗi, mỗi lỗi một commit có test): webhook SePay kiểm secret trước khi đụng DB, bỏ qua tiền ra, không lưu khóa bí mật,
không mở lại gói của đơn đã hoàn tiền; gói trọn đời không còn bị đặt hạn 1 tháng; hai yêu cầu tạo đơn cùng lúc chỉ sinh một đơn; nâng cấp
thủ công, thêm gói và báo nộp quỹ không trả 500 sau khi đã ghi xong; sửa đợt thu không tồn tại trả 404; chỉ duyệt được khoản quỹ đang chờ.
Kiểm SQL thật trên TiDB `cap2_test` bằng `Backend/tests-integration/payment-fund.test.js`. Chưa thử SePay thật và MySQL thật.

**Triển khai:** không cần migration. Bản cũ có thể đã lưu khóa webhook trong `payments.raw_response`, chỉ khi có bên gọi webhook gửi khóa trong
nội dung (SePay gửi khóa ở header nên bình thường không dính). Kiểm trên DB thật, câu này chỉ đọc:

```sql
SELECT id, status, created_at FROM payments
WHERE provider = 'sepay'
  AND LOWER(CAST(raw_response AS CHAR)) REGEXP '"[^"]*(secret|token|authorization|password|api[ _-]*key)[^"]*" *:';
```

Có dòng nào thì đổi `SEPAY_WEBHOOK_SECRET` (ở máy chủ và trên SePay) trước, vì khóa cũ có thể còn trong bản sao lưu. Sau đó sao lưu bảng rồi xóa
các trường đó, ví dụ `SET raw_response = JSON_REMOVE(raw_response, '$.secret', '$.apiKey', '$.sepay_payload.secret', '$.sepay_payload.apiKey')`
cho đúng các `id` vừa tìm được. Chưa chạy câu nào trên DB thật.

| Cần người quyết | Hiện trạng |
| --- | --- |
| Webhook thiếu `transferType` | Vẫn coi là tiền vào, như trước. SePay luôn gửi trường này ở mẫu mặc định; nếu trên SePay đang dùng mẫu nội dung tự soạn thì phải thêm `transferType`, không thì tiền ra không nhận ra được |
| Khách chuyển tiền hai lần cho một đơn đã trả | Lần sau được trả 200 "đã xác nhận trước đó" nhưng không lưu lại để hoàn tiền; chỉ thấy trên SePay. Tương tự với đơn đã hoàn tiền |
| Sửa lại quyết định duyệt quỹ | API không còn đổi được khoản đã duyệt hoặc đã từ chối (giao diện vốn không có nút này). Muốn sửa nhầm thì cần thêm chức năng riêng |
| Khoản chi "chờ duyệt" | Danh sách chờ duyệt hiện cả khoản chi, nhưng nút duyệt gửi id sang API của khoản thu: có thể duyệt nhầm khoản thu đang chờ trùng id. Giao diện hiện chỉ tạo khoản chi đã duyệt nên ít gặp. Chọn: ẩn nút với khoản chi hay làm API duyệt chi |
| Gói trọn đời | DB và mã ghi hạn NULL, nhưng API thêm/sửa gói không cho chọn `lifetime`, trang Gói dịch vụ coi gói không có hạn là chưa kích hoạt (cho mua gói thấp hơn) và hiện đơn vị "tháng". Mua gói tháng khi đang trọn đời sẽ thành có hạn. Chọn: hỗ trợ hẳn hay bỏ |
| Nâng cấp thủ công cùng gói còn hạn | Tính lại từ hôm nay, không cộng dồn như thanh toán SePay; bấm hai lần ghi hai khoản |

Ba việc còn mở của lượt này (thời gian chờ SePay, giữ đủ các lần chuyển sai tiền, 404 khi dòng họ không tồn tại) đã sửa ở nhánh `d2612c-be-g`.

## Lượt 26/12/2026 – cây lớn và khung nhìn của cây (nhánh `d2612c-cay-lon`)

Đã làm:

- Lưu bố cục chỉ gửi `{id, tree_x, tree_y, display_order}`. 1.500 người: 2,12 MB (413) còn 96 KB; 3.000 người: 4,25 MB còn 194 KB; 20.000 người (mức tối đa): 1,37 MB, dưới `BODY_LIMIT` 2 MB nên không chia lô.
  Máy chủ ghi vị trí, đường nối, cỡ thẻ, kiểu cây trong một giao dịch: một lô lỗi thì hoàn tác hết. Thân yêu cầu kiểu cũ (`people`) vẫn nhận.
- Tải lại không thay cây bằng khung chờ (thành viên, quản lý, quản trị); cây xếp rộng ra thì khung nhìn đi theo người đang chọn hoặc thẻ ở giữa. Quyền sửa bằng khóa tạm chỉ mở khi dữ liệu kèm liên hệ đã về.
- Tự canh cây nhường lệnh đưa tới người (`utils/tree-editor/autoFitGuard.js`), và không canh lại khi chỉ thêm vài người. Phép căn chừa khung trợ lý (`visibleViewport`); khung nổi mới chỉ cần gắn `data-tree-cover`.
- Mở cây rộng quá mức thu nhỏ nhất thì căn vào một thẻ có thật; trước đây có thể mở ra khoảng trống giữa hai nhánh.
- Ô tìm người dùng chung `shared/utils/searchText.js` (gõ "dinh" ra "Đinh"); câu lỗi "Kiểm tra cây" qua i18n.

Số đo (trang xem thử, bản dev, Chrome không GPU, cùng máy):

| | 1.500 người trước → sau | 3.000 người trước → sau |
| --- | --- | --- |
| Lần React dựng cây đầu tiên | khoảng 1.100 → 290 ms | khoảng 1.950 → 450 ms |
| Bộ nhớ JS lúc mở (sau khi dọn) | 45 (18) → 15 (15) MB | 65 (26) → 26 (19) MB |
| Khựng khi thả thẻ (commit lâu nhất) | 159 → 109 ms | 248 → 151 ms |
| Chọn một người (commit lâu nhất) | 112 → 94 ms | 97 → 100 ms |
| Kéo thẻ, kéo nền | 52–60 khung/giây, kéo nền không commit | như bên trái |

| Việc còn mở | Công sức |
| --- | --- |
| Cây lớn chưa ai kéo tay, mở mặc định 3 đời: các thẻ vẫn đặt theo chỗ của cả cây (1.000 người rộng khoảng 130.000 px) nên khung chỉ thấy 1–2 thẻ. Nên xếp riêng phần đang hiện khi cây chưa có vị trí kéo tay; đổi cách vẽ nên cần chạy lại `treeSceneUpdate.js` | M |
| Đường quan hệ giữa hai người ở rất xa nhau: thu tới mức nhỏ nhất (30%) vẫn không vừa khung, nhất là khi khung trợ lý đang mở | S |
| Chọn một thẻ làm mọi thẻ trong khung (khoảng 100) vẽ lại vì đổi trạng thái mờ; có thể đổi sang đánh dấu bằng CSS ở lớp cha | S |
| Khung trợ lý nên gắn `data-tree-cover` để bỏ `.ai-chat-window` khỏi `useTreeNavigation.js` (chưa sửa vì `features/ai-chat` đang có người làm) | S |
| `shared/utils/treeLayoutSettings.js`: `saveTreeLayoutSettings` không còn nơi gọi; xóa cùng dòng export ở `manager/common.service.js` | S |
| Vượt giới hạn thân yêu cầu, máy chủ trả nguyên câu tiếng Anh "request entity too large" (`server.js`) | S |
| Các ô tìm khác vẫn phải gõ đúng dấu: tìm dòng họ và tài khoản ở trang quản trị, sự kiện/người ở `events-tasks/model/taskView.js`, `ai-chat/components/PersonContextSelector.jsx`; nên dùng `normalizeSearchText` | S |
| Ảnh mẫu `1280_*_chon-nguoi`, `chon-nua-the`, `duong-quan-he` ở `docs/anh/` chụp lúc tự canh còn ghi đè; ảnh mới đưa đúng tới người nên lệch, cần chụp lại bộ mẫu | S |

## Lượt 26/12/2026 tối – socket, AI soạn bài, giao diện (nhánh `d2612c-socket-fe`)

Đã sửa các lỗi #4, #5, #6, #14–17, #23–29 của đợt soát và một số lỗi cùng loại (xem từng commit). Còn mở:

| Việc | Hiện trạng | Công sức |
| --- | --- | --- |
| Socket chậm biết tài khoản bị khóa, đổi mật khẩu, đổi họ | Máy chủ chỉ kiểm lại phiên theo chu kỳ (`SOCKET_RECHECK_MS`, mặc định 5 phút), nên trong khoảng đó vẫn nhận sự kiện của họ cũ. Muốn ngắt ngay thì nơi khóa/đổi họ (admin, manager, member) phải báo cho socket | S |
| `onlineUsers` giữ một socket cho mỗi tài khoản | Mở hai tab rồi đóng một tab có thể báo sai trạng thái trực tuyến. Mới đọc mã | S |
| `MemberProfile.jsx`: lưu một form thì tải lại cả hồ sơ | Nội dung chưa lưu ở form khác trên cùng trang bị mất. Mới đọc mã | S |
| `MemberProfile.jsx`: `updateStoredUser` chạy khi phản hồi về muộn | Đăng nhập tài khoản khác trong lúc chờ thì tên người cũ có thể ghi vào phiên mới. Mới đọc mã | S |
| `useMemberDashboard.js`: form nhắc việc | Chữ gõ thêm trong lúc đang lưu bị xóa khi lưu xong; tải nền có thể tạm thay khung chat khi đang gửi. Mới đọc mã | S |
| `Login`, `InviteAccept`, `CompleteProfile`: rời trang khi đang gửi | Phản hồi về muộn vẫn lưu phiên và chuyển trang. Mới đọc mã; cần chốt hành vi mong muốn | S |
| Lịch: xóa đúng sự kiện đang sửa | Form không đóng mà thành form tạo mới trống (có từ trước) | S |

## Lượt 26/12/2026 – dọn hook cây gia phả (nhánh `d2612-cx-treehooks`)

Đã làm: hết 11 cảnh báo ESLint của `features/tree`; mọi thao tác kéo dùng chung `hooks/usePointerDrag.js` (hủy khi `pointercancel`, mất focus
cửa sổ, ngón thứ hai; gỡ listener khi rời cây); hàng đợi lưu bố cục tách ra `utils/tree-editor/layoutWriter.js`; thông báo chọn nhiều thẻ qua i18n.

| Việc còn mở | Công sức |
| --- | --- |
| `pages/UserFamilyTree.jsx`: mỗi lần tải lại (kể cả realtime có người khác sửa cây) trang thay cả cây bằng khung chờ, nên thành viên mất mức thu phóng, thẻ đang chọn và form đang mở; nên chỉ hiện khung chờ khi chưa có dữ liệu | S |
| `utils/treeValidation.js`: câu lỗi "Kiểm tra cây" (thiếu tên, sai giới tính, tuổi cha mẹ...) còn viết cứng tiếng Việt, bản tiếng Anh chưa dịch; vài câu đã có sẵn ở `tree.ageConstraint.*` | S |
| `pages/ManagerGenealogy.jsx`: `normalizeSearchText` riêng không đổi "đ" thành "d", tìm "dinh" không ra "Đinh"; nên dùng hàm ở `hooks/useTreeSearch.js` | S |

## Lượt 26/12/2026 – tải tệp, lượt 2: thu nhỏ ảnh, giới hạn thật, phát theo đoạn (nhánh `d2612c-tai-file-2`)

**Giới hạn thật, đo trên TiDB 8.5.3 serverless (`cap2_test`):**

| Tầng | Mức |
| --- | --- |
| Cột `media_files.image_data` | LONGBLOB, 4 GB: không phải chỗ chặn |
| Một dòng của TiDB (`txn-entry-size-limit`) | 6.291.456 byte gồm mọi cột, vượt thì lỗi 8025. Tệp lớn nhất lưu được 6.290.526 byte với tên tệp dài nhất |
| `max_allowed_packet` | 64 MB. Dữ liệu gửi dạng hex gấp đôi nên tệp trên khoảng 32 MB làm DB ngắt kết nối (trước đây thành lỗi 500) |
| multer (tệp nằm trong RAM) | theo `Backend/src/config/uploadLimits.js`: 5,9 MB, ảnh đại diện 5 MB, ghi âm giọng nói 25 MB (nằm trên đĩa) |
| Thân JSON/form của Express | `BODY_LIMIT` 2 MB, không áp dụng cho tệp |

Đã làm: một nguồn giới hạn ở backend, giao diện đọc qua `GET /api/media/limits`; ảnh được thu nhỏ ở trình duyệt (cạnh dài 1920px, ảnh đại diện 768px;
xoay theo EXIF, bỏ GPS, giữ nền trong suốt, không đụng GIF/ảnh động); `/api/media/:id` trả theo đoạn; lệnh `scripts/media-orphans.js` báo cáo tệp bỏ dở;
từ chối ảnh chỉ có vài byte chữ ký và MP4 có hình gửi vào đường ghi âm. Mã tải tệp dùng chung: `Frontend/src/api/mediaUpload.js` (`uploadImage`).

Lưu ý khi triển khai: không cần migration. Biến 50 MB cũ trên máy chủ không cần xóa, mã tự hạ về 5,9 MB. Nên đưa Backend lên trước hoặc cùng lúc Frontend.

| Việc còn mở | Công sức |
| --- | --- |
| Nối `uploadImage(file, { usageType: "other" })` thay cho `apiRequest("/api/upload")` ở `ClanFundPage.jsx` (`handleQRUpload`) và `MemberFundPage.jsx` (`handleUploadBill`), hiện lỗi bằng `friendlyErrorMessage`. Hiện ảnh chụp bill/QR trên 5,9 MB vẫn bị máy chủ từ chối, và trang quỹ chỉ báo câu lỗi chung | S |
| `TimeCapsulePage.jsx`: ảnh đã tự thu nhỏ vì trang gọi `uploadImage`. Còn thiếu lúc quay video: đặt `videoBitsPerSecond`, cộng `event.data.size` trong `ondataavailable` và tự dừng khi gần `limits.video` (`loadUploadLimits()`). Nay quay quá dài chỉ bị báo sau khi bấm dùng video | S |
| Thử trên iPhone/Safari và Firefox thật: chọn ảnh HEIC, phát video và ghi âm. Mới thử Chromium, gồm cả giả lập trình duyệt thiếu OffscreenCanvas và WebP | S |
| Chạy `media-orphans.js` ở chế độ báo cáo trên bản thật rồi quyết có xóa không | S |
| MP4 gửi vào đường ghi âm mà không đọc được `moov` thì vẫn nhận như cũ vì không đủ căn cứ từ chối | S |
| Tệp GEDCOM vẫn khai 5 MB ở hai nơi (`gedcomParser.js`, `gedcomImport.js`); có thể gộp vào `uploadLimits.js` | S |
| Test tích hợp dọn mọi dữ liệu `ITEST_` trên `cap2_test`: hai người chạy cùng lúc sẽ xóa dữ liệu của nhau. Nên gắn mã riêng cho mỗi lượt chạy | S |

## Lượt 26/12/2026 – tải tệp lên và quyền xem ảnh (nhánh `d2612-cx-upload`)

Đã làm: kiểm loại tệp theo nội dung, đóng lối xem ảnh ẩn danh (`?k=`, media cũ, `/uploads`), quyền xem suy từ dữ liệu đang dùng tệp
(quy tắc ở `PHAN_QUYEN.md`), chặn gắn tệp của người khác, sửa ảnh bài chờ duyệt không hiện ở trang Duyệt chờ.

Lưu ý khi triển khai:

- Đưa Backend và Frontend lên cùng lúc. Frontend cũ không gắn token cho URL có `?k=` nên ảnh sẽ trống nếu Backend mới chạy trước; người đang mở trang cần tải lại.
- `BACKEND_PUBLIC_URL` nên là địa chỉ backend thật. Sai thì ảnh trong ứng dụng vẫn hiện (giao diện tự đổi về địa chỉ API), riêng ảnh trang chủ dùng nguyên URL đã lưu.
- `Backend/uploads` và `Backend/storage/recordings` phải là thư mục thật, không phải liên kết (symlink/junction): mã từ chối đi qua liên kết.
- Không cần migration.

| Việc còn mở | Công sức |
| --- | --- |
| Trước khi lên bản thật: đếm ảnh mà không dữ liệu nào dùng và không ghi dòng họ (`media_files.clan_id IS NULL`), chỉ admin và người tải lên xem được. Chưa chạy vì không đụng DB thật | S |
| Token xem ảnh nằm trên URL, sống 24 giờ và mở được mọi ảnh người đó có quyền xem: chép địa chỉ ảnh gửi cho người khác là gửi cả quyền xem. Token không gọi được API, bị thu hồi khi đổi mật khẩu. Có thể rút ngắn hạn hoặc ký theo từng tệp | M |

## Lượt 26/12/2026 – bảng thông tin người trên cây (nhánh `d2612-cay-1`)

Đã làm: dòng "Bạn gọi người này là" (`useViewerKinship`, `model/viewerKinship.js`), tuổi hoặc hưởng thọ, số con cháu (`PersonFacts`);
can chi và mệnh dưới ô ngày sinh (`BirthYearHint`, `shared/utils/canChi.js`); ô quê quán có gợi ý tỉnh; nút và ô nhập cao từ 44px.

| Việc còn mở | Công sức |
| --- | --- |
| Máy chủ chỉ trả cách gọi khi đường quan hệ tối đa 8 bước; họ hàng xa hơn hiện "Chưa tìm thấy quan hệ" dù có tổ tiên chung | S |

## Lượt 26/12/2026 – "Hồ sơ cần bổ sung" trên cây (nhánh `d2612-cay-2`)

Đã làm: mục "Hồ sơ cần bổ sung" trong menu "⋯" của cây (`model/missingInfo.js`, `MissingInfoDialog`), mở sẵn bằng `?missing=birth|photo|hometown|death...`;
thanh "Tiếp: <tên>" sau khi đóng form; liên kết từ trang thống kê (admin kèm `?clan=`); `ui/Modal` không còn bị đẩy khỏi màn hình khi nội dung dài.

| Việc còn mở | Công sức |
| --- | --- |
| Form sửa người (`PersonInspector`) chưa đánh dấu hay cuộn tới đúng ô còn thiếu khi mở từ danh sách | S |
| Ảnh đang chờ duyệt: cây tính là đã có, trang thống kê tính là chưa có, nên hai số có thể lệch | S |

## Lượt 26/12/2026 – phần hỏi quan hệ và hồ sơ của trợ lý (nhánh `d2612-chat-4`)

Đã làm: `pathPeople` cho mọi câu có đường quan hệ (`relationPathDetails.js`), câu giải thích "Gọi là ... vì ..." (`kinshipReason.js`);
"X là ai" khớp nhiều người thì hỏi lại kèm `candidates` (`personInfoTarget.js`); 429 có `retryAfterSec` và `Retry-After`;
"những ai mệnh Kim", "ai cùng mệnh với tôi", "hồ sơ của tôi còn thiếu gì", "ai chưa có cha mẹ", "vì sao tôi gọi X là chú";
ngày giờ trong câu tạo/sửa/tra lịch tính theo giờ Việt Nam; `treeFocusParams` nằm ở `shared/utils`.

| Việc còn mở | Công sức |
| --- | --- |
| Hàng nút tên người dưới câu trả lời danh sách: hai người trùng hệt họ tên thì hai nút giống nhau (chữ trong câu đã có năm sinh) | S |
| "Hồ sơ của tôi còn thiếu gì" chỉ nêu tên trang Hồ sơ cá nhân, chưa có nút mở trang | S |

## Lượt 26/12/2026 – giao diện trợ lý (nhánh `d2612-chatui`)

Đã làm: đường quan hệ có tên từng người, bấm mở cây; nút chọn người khi tên khớp nhiều người; gợi ý theo đúng câu trả lời cuối.

| Việc còn mở | Công sức |
| --- | --- |
| Backend: trả `pathPeople: [{ id, name }]` ở `answerViewerKinshipChain` và nhánh "tôi và X" của `handleCompareRelationship` (đang thiếu `evidence`), để thẻ người ở giữa đường có tên | S |
| Backend: "Có N người khớp: ..." (`person_info`) mất xuống dòng giữa các người; nên trả `needsClarification` + `candidates` như câu quan hệ (hiện giao diện tự dựng nút, bỏ qua khi tên trùng hệt) | S |
| Backend: 429 của trợ lý chưa có `retryAfterSec` nên giao diện không nói được phải chờ mấy phút | S |

## Lượt 26/12/2026 tách module lịch (nhánh `d2612-lich-tach`)

Đã làm: `calendar.controller.js` 991 dòng tách thành controller / service / repository; bỏ ALTER/CREATE lúc chạy; sửa các lỗi
ghi ở `git log 1a0debd..d2612-lich-tach -- Backend/src/modules/calendar`.

**Triển khai:** sao lưu DB, chạy `npm run migrate` (file mới `2026_12_26_calendar_runtime_schema.sql`) TRƯỚC khi đưa mã mới lên.
Mã không còn tự thêm cột: DB thiếu `calendar_events.visibility` hoặc `events.start_date/end_date` thì mở lịch báo lỗi 500; thiếu
`person_id/repeat_yearly` thì lịch vẫn chạy nhưng không gắn người, không lặp hằng năm. DB đang chạy bản cũ và đã từng mở lịch
(không bật `DISABLE_RUNTIME_DDL`) thì đã có đủ cột. Giờ bắt đầu gửi nhắc: `REMINDER_START_HOUR` (mặc định 7).

| Việc còn mở | Công sức |
| --- | --- |
| Đề xuất: đổi `person_id`, loại hoặc bật/tắt lặp của lịch đã nhắc không đặt lại `reminder_sent_at` (chỉ đổi ngày hoặc số ngày nhắc mới đặt lại) – cần chốt có muốn nhắc lại không | S |
| Lịch vẫn gọi `ensureGenealogySchema`, `ensureArchivedMembersTable` (module khác, còn ALTER lúc chạy) trước khi tính giỗ, sinh nhật | S |
| Nhắc lịch chung chỉ gửi cho tài khoản gắn người trong dòng họ (`people.clan_id`); tài khoản chỉ vào họ qua `account_clans` xem được lịch nhưng không nhận nhắc | S |
| Dự án chưa có logger chung: module lịch vẫn ghi lỗi bằng `console.error` như các module khác | M |
| Các module khác còn `require('../calendar/calendar.controller')` để lấy hàm đổi lịch, tính giỗ; nên trỏ thẳng `lunarConversion.js`, `personAnniversary.service.js` rồi bỏ re-export | S |
| Chưa chạy thử `npm run migrate` và `tests-integration` với file migration mới trên DB thật kiểu cũ (mới kiểm bằng DB giả, và PREPARE không EXECUTE trên `cap2_test`) | S |

## Lượt 26/12/2026 backend cây và quản trị (nhánh `d2612-be-b`)

Đã sửa 16 nhóm lỗi, xem `git log 1a7c3ed..d2612-be-b`. Việc còn mở, tìm thấy khi đọc mã nhưng chưa sửa:

| Việc còn mở | Công sức |
| --- | --- |
| Member có mã sửa giới hạn vẫn ghi đè được thiết lập bố cục và kiểu cây của cả họ (`genealogy.editKeyScope.test.js` đang khóa hành vi này) – cần chốt có cho phép không | S |
| `manager/event.service.js` (`ensureManagerEventScheduleColumns`) còn ALTER TABLE và cập nhật `events` của mọi dòng họ khi chạy (phần của lịch đã bỏ 26/12; migration `2026_12_26_calendar_runtime_schema.sql` đã phủ đúng các cột đó nên xóa được); hai tiến trình chung DB thử có thể làm `admin-queries.test.js` lúc đỏ lúc xanh | M |

| Cây: ở 1280px khung chat che một phần thẻ người vừa mở; cần cho cây canh lệch khi khung chat đang mở | S |

## Lượt 22/12/2026 AI (subagent) – danh xưng ghép, "X làm gì", câu hỏi tiếp (nhánh `d2212-ai`)

Chi tiết: `docs/tu-dong/NHAT_KY.md`. Đã làm: "Bà cô Năm", "ông chú Bình", "bà thím Nga", "ông dượng Đức", "bà cô út"
tra theo cách gọi rồi lọc tên/thứ bậc (`titledKinName.js`); "X làm gì / đang làm gì" nói rõ gia phả không có nghề và việc
đang làm, trích tiểu sử nếu có (`intents/personActivity.js`, `personWork.js`); "Còn con thì sao?" sau "Chồng bà ấy là ai?";
"bố t", "của t" = tôi; "Cô Hạnh tên gì?", "Bà cô Mai của tôi là ai?". Số đo: Backend 729 → 737; e2e 200/200, hội thoại 31 → 37;
accent 475 → 515.

| Việc còn mở | Công sức |
| --- | --- |
| Câu thử còn chưa hiểu: "An là cháu gì của tôi?", "Tôi có mấy đứa cháu?", "a chị e của t gồm những ai" (a/e không có dấu gạch chéo) | S |
| "Ông cố tôi là ai?" trả cả cụ ông lẫn cụ bà (chưa lọc theo giới) | S |
| "Bà cô Hạnh" khi Hạnh là cô (không phải bà cô): trả "chưa tìm thấy"; có thể gợi ý "Đinh Thị Hạnh là cô của bạn" | S |
| Không dấu "bo t", "ba mo", "ong duong" chưa nhận (cố ý: trùng "bà Mơ", "ông Dương"; "t" chỉ nhận sau chữ có dấu) | S |

## Lượt 22/12/2026 UI (subagent) – kiểm thử tương tác + sửa UX cây, xuất ảnh, trợ lý AI (nhánh `d2212-ui`)

Chi tiết: `docs/tu-dong/NHAT_KY.md`, ảnh trước/sau 390×844 và 1280×800 tại `docs/anh/ui-2212/`.

Đã làm: bộ thử Playwright không cần DB trên trang xem thử (`e2e/playwright.ui.config.mjs`, `cd e2e && npm run test:ui`, 12 test);
sửa bảng "Tìm người" điện thoại mất chữ khi gõ (giật focus), bẫy/trả focus cho bảng trượt, hộp thoại "Chọn thao tác" và xuất ảnh
(tên, Esc, focus, `aria-pressed`, nút 44 px), nhãn nút xoá tìm kiếm, vùng chạm nút "↑" trên thẻ, nhãn nút "Xuống tin mới".

| Việc còn mở | Công sức |
| --- | --- |
| Đưa `npm run test:ui` (e2e/ui) vào CI: chỉ cần Node + `npx playwright install chromium`, không cần MySQL | S |
| Công cụ sửa tiêu đề cây (`TreeCanvasTitle`: màu, cỡ chữ, đặt lại) trên điện thoại chỉ ~23 px và hiện khi chạm vào tiêu đề; cần quyết: ẩn trên điện thoại hay làm to | S |
| Ngày sinh trong kết quả "Tìm người" còn dạng ISO `1920-03-12`; nên hiện `12/03/1920` (dùng chung bộ định dạng ngày của cây) | S |
| Hộp thoại thêm/sửa người (`CreatePersonDialog`, `PersonInspector`) và `fte-coupleInspector` chưa rà Esc/focus/tên như hai hộp thoại đã sửa | M |
| `check-file-size.js` báo 1 file Backend đã giảm: chạy `node Backend/scripts/check-file-size.js --update` ở lượt có sửa Backend | S |

## Lượt 15/12/2026 UI (Codex) – tối ưu UI/UX Trợ lý AI và Cây gia phả (nhánh `d1512-ui`)

Chi tiết: `docs/tu-dong/NHAT_KY.md`, ảnh trước/sau 390×844 và 1280×800 tại `docs/anh/ui-1512/`.

Đã làm:
- Trợ lý AI: trạng thái đang trả lời có nhãn + skeleton, báo lỗi/mất mạng rõ ràng kèm nút thử lại (kể cả lỗi tải ngữ cảnh), ô nhập đa dòng tự giãn (`Enter` gửi / `Shift+Enter` xuống dòng) + bám `visualViewport` trên điện thoại, cuộn tự động không giật khi đang đọc tin cũ + nút "Xuống tin mới", gợi ý câu hỏi theo ngữ cảnh (vùng chạm ≥ 44 px, gợi ý cuộn ngang), đường quan hệ dạng bước dọc dễ đọc trên màn hẹp, `aria-live` và điều hướng bàn phím.
- Cây gia phả: bảo vệ thao tác chụm zoom/chạm thẻ trên màn cảm ứng (`touchDrag.js`, hủy kéo khi có ngón thứ hai, ngưỡng kéo cảm ứng 10 px, `touch-action: none`), khóa nút zoom ở biên, rà thanh công cụ + đóng sheet điện thoại bằng `Esc` + vòng `:focus-visible`, trạng thái đang tải dạng skeleton cây và trạng thái trống có hướng dẫn + nút hành động (`TreeCanvasState`).
- Số đo: Frontend 271/271 test (máy Windows: 3 mẫu `treeScene.snapshot` random120/500/2000 đều xanh), lint 0 lỗi (14 cảnh báo cũ), build đạt, `check:css` xanh (1793 hex, 253 class btn/modal); gốc repo `npm test` (Backend 714/714 + Frontend 271/271) và `npm run lint` xanh.

| Việc còn mở | Công sức |
| --- | --- |
| Thử nghiệm thực tế trên điện thoại thật (iOS Safari, Android Chrome): bàn phím ảo với `visualViewport` trong Trợ lý AI, thao tác kéo/chụm zoom hai ngón trên Cây gia phả | S |
| ~~Bổ sung kiểm thử trình duyệt cho mất mạng/thử lại, "Xuống tin mới", sheet điện thoại của cây~~ — xong 22/12 (`e2e/ui/`, `npm run test:ui`) | ✅ |

## Lượt tự động 11/12/2026 (chiều) – trợ lý trả lời thêm nhiều câu hỏi thường ngày

Chi tiết: `docs/tu-dong/NHAT_KY.md`, bản gốc `docs/tu-dong/goc/2026-12-11_1225/`. Không commit, không push.

Đã làm (việc 43–52): "ngày dương" không còn bị hiểu là "dượng"; đếm theo chi, theo họ, tuổi trung bình; ngày cưới; liệt kê
theo đời, còn sống, đã mất; đổi ngày âm/dương; quê quán, con nuôi, thọ nhất, chưa lập gia đình; sinh nhật, mất bao lâu,
anh chị em khác mẹ; đếm trùng tên, quê nội/ngoại; "nhà vợ/chồng tôi"; đếm con của một người, con cả của "tôi", em út và
người lớn nhất trong anh chị em, đếm anh em trai/chị em gái. Số đo: Backend 714/714; e2e 200/200 + 23/23; accent 422/422; check-file-size,
check-accent-strip xanh. Hai dòng "Ai trên 80 tuổi…" và "X cưới năm nào" ở lượt sáng đã xong.

| Việc còn mở | Công sức |
| --- | --- |
| Frontend: 3 test `treeScene.snapshot` (random120/500/2000) đỏ trên Linux, kể cả ở `3c347a6`. Đã đối chiếu ngày 15/12 trên Windows, Node 26.9.0 đạt 263/263. Còn tìm nguyên nhân khác biệt trên Linux. | S |
| Lỗi thật: thứ tự anh chị em trên cây đổi theo thứ tự dữ liệu vào khi có người thiếu ngày sinh – `docs/tu-dong/de-xuat/thu-tu-anh-chi-em-tren-cay.md` (cần quyết vì đổi ảnh chuẩn) | S |
| Chú thích chứa họ tên người thật (danh sách "thêm con cho…") ở cuối `FamilyTreeEditor.jsx` đã bỏ khỏi mã khi tách file (26/12, `f028944`), vẫn còn trong lịch sử git (bản `88e8275`); còn phải xem có cần nhập những người đó vào gia phả không | S |
| Nâng ngưỡng CI accent lên 422, hội thoại lên 23: `docs/tu-dong/de-xuat/ci-nang-min-accent.md` | S |
| ~~15/12 — “chu nam lam gi” vẫn chưa rõ là hỏi nghề hay hoạt động.~~ Xong 22/12 (xem mục Lượt 22/12/2026 AI). | M |
| Cần nhóm quyết: cha nuôi trong câu "cha của X"; nghĩa "chắt nội/ngoại"; "ai mất sớm nhất" | M |
| Nhóm xem lại: câu đổi ngày âm/dương trả lời bằng tính lịch, không đọc dữ liệu dòng họ | S |

## Lượt tự động 11/12/2026 (sáng) – ảnh xuất cây, câu hỏi về gia đình

Chi tiết: `docs/tu-dong/NHAT_KY.md`, bản gốc `docs/tu-dong/goc/2026-12-11_0730/`. Không commit, không push.

Đã làm (việc 34–41): biểu tượng không đè chữ khi font lỗi; ảnh xuất cây có ảnh đại diện; chữ cái đầu và tên dài trên thẻ;
trợ lý trả lời "tuổi con gì", "nhà X có mấy người", con theo thứ bậc, "có ai tên X trong họ", đời của một người, "tên vợ X",
"ai sinh ra X". Số đo: Backend 685/685; e2e 200/200 + 23/23; accent 391/391; Frontend 260/263, lint 0 lỗi, build đạt.

| Việc còn mở | Công sức |
| --- | --- |
| Thử xuất ảnh có ảnh đại diện trên bản chạy thật (CORS máy chủ ảnh) và trên iPhone/Safari | S |
| Nhóm xem lại cách hiểu "gia đình X" (vợ/chồng + con; chưa lập gia đình thì cha mẹ + anh chị em) | S |
| "Nhà ngoại/nhà vợ tôi có mấy người?" còn trả số cả dòng họ | S |
| "Ai trên 80 tuổi?", "Ai tuổi Thìn?", "Ai cùng tuổi với tôi?" chưa trả lời được | M |

## Lượt tự động 11/12/2026 (rạng sáng) – AI hỏi tuổi, người thân của người khác, ngày sinh, xuất ảnh cây

Chạy tự động; chi tiết: `docs/tu-dong/NHAT_KY.md`, bản gốc `docs/tu-dong/goc/2026-12-11_0215/`. Không commit, không push.

Đã làm (việc 24–33): hỏi tuổi người tên "Nam" không còn trả tổng số thành viên; **sửa lỗi ngày sinh kiểu Date của DB thật**
(xếp con sai thứ tự, mất năm sinh, ngày lưu/hiển thị lùi một ngày); lớn/nhỏ tuổi nhất theo đời, theo bên; "vợ của chú Nam"
đứng ở vị trí tên người; "X là vợ/chồng của ai"; so tuổi hai người, "là anh hay em của"; "cháu trai/cháu gái của X"; xuất ảnh
cây không cắt tên dòng họ dài, không hỏng vì ký tự lạ trong tên.
Số đo: Backend 652 → 670 test; e2e chính 200/200 + hội thoại 23/23; accent 362 → 391/391; check-file-size, check-accent-strip xanh.

| Việc còn mở | Công sức |
| --- | --- |
| **Kiểm tra DB đang dùng:** trước khi sửa (việc 25), hàm `fmtSqlDate` có thể đã lưu ngày sinh/mất/cưới **lùi một ngày** (máy giờ +7). So vài người có giấy tờ; nếu lệch thì sửa dữ liệu (cần quyết, không tự động). | S |
| Nâng ngưỡng CI accent lên 391, hội thoại lên 23: `docs/tu-dong/de-xuat/ci-nang-min-accent.md`. | S |
| ~~“Bà cô Năm là ai?” vẫn chưa phân biệt được danh xưng ghép và tên riêng.~~ Xong 22/12 (xem mục Lượt 22/12/2026 AI). | M |

## Lượt tự động 10/12/2026 (tối) – AI hỏi quan hệ: nhãn, thông gia, "A là gì của B", phương ngữ Trung

Chạy tự động không người trực; chi tiết từng việc, file đổi và bản gốc để hoàn tác: `docs/tu-dong/NHAT_KY.md`,
`docs/tu-dong/goc/2026-12-10_2105/`. Không commit, không push: thay đổi nằm ở cây làm việc của main local.

Đã làm: nhãn chiều ngược lệch một đời (`describeKinship`: cháu của em trai không còn bị gọi "chắt"); người thân bên dâu/rể gọi
bằng mô tả thay vì "anh họ" (`genealogy/core/kinshipInLaw.js`, "em trai của chị dâu"); chuỗi đảo cạnh con in "cha:" cho người mẹ
(`relationshipEngine.reverseEdgeType`); "A là gì của B" với hai họ tên (trước trả "ngoài phạm vi"); "là chi/tên chi" miền Trung,
"mệ nội", "ôn nội/ngoại"; "bên nội/ngoại của <họ tên>"; "vợ của bác Bình sinh năm nào"; "chút", "chít".
Số đo: Backend 621 → 652 test; e2e chính 200/200 + hội thoại 21 → 23/23; accent 322 → 362/362 (40 câu đo mới); check-file-size, check-accent-strip xanh.

| Việc còn mở | Công sức |
| --- | --- |
| ~~Nâng ngưỡng accent lên 362~~ Thay bằng mục 391 ở lượt 11/12. | S |
| Frontend `tests/treeScene.snapshot.test.js` lệch mã băm trên Linux ở Node 22.23 và 24.24. Kết quả đối chiếu Windows nằm ở mục đầu. | S |
| ~~"Bố tôi là gì của Trần Văn Hưng?", "Bà nội là gì của X", "Chú tôi là gì của X"~~ Xong (việc 8). Còn "Chú út là gì của X" (danh xưng + thứ bậc) và "ba toi …" không dấu hai nghĩa: đi đường cũ. | M |
| ~~"Bên nội của bố tôi"~~ Xong (việc 9); còn "ben noi cua ba toi" không dấu hai nghĩa (unknown như cũ). | S |
| "chắt nội/chắt ngoại": cần thống nhất nghĩa (nhãn describeKinship đời thứ 3 không tách nội/ngoại). | S |
| ~~Đường dự phòng `kinshipPathInterpreter.js` gọi cháu của anh chị em ở đời +2 là "chắt họ"~~ Xong (việc 15). | S |
| ~~Chuẩn hóa câu: "chi trưởng" mất chữ "trưởng"; "thuộc chi nào" thành "chị nào"~~ Xong (việc 10). Hỏi theo chi/nhánh xong ở lượt 26/12 (`intents/branch.js`). | S |
| ~~Câu thử thêm còn trượt: "Bố tôi có mấy anh chị em?", "Ông Hòa có bao nhiêu cháu?", "Cô tôi lấy chồng chưa?", "Ông nội và bà nội tôi là ai?", "Ai trong họ tên Linh?"~~ Xong (việc 17–19). | M |
| Con nuôi: "Cha của Đinh Văn Phúc là ai?", "Đinh Văn Phúc là con nuôi của ai?" trả "chưa có thông tin" dù gia phả ghi cha nuôi (Đinh Văn Bình); `getParentsOf` chỉ đọc cạnh father/mother. Cần quyết: câu "cha của X" có kể cha nuôi không. | S |
| ~~Câu thử thêm còn trượt (đợt 2): thứ bậc của một người, "có phải anh em ruột không"~~ Xong (việc 21–22). | S |
| ~~Còn trượt (đợt 3): "Cháu gái của ông Hưng", "lớn tuổi nhất bên ngoại", "Vợ chồng ông Hưng là ai?"~~ Xong (việc 26, 28, 30). | S |
| Nhãn mô tả bên dâu/rể dài khi đi hai bước ("vợ của em trai của chị dâu của …"); nếu nhóm muốn từ ngắn (ví dụ "thông gia") thì đổi ở `kinshipInLaw.js`. | S |

## Đợt 10/12/2026 (b) – AI: mục C và L15 (nhánh `d1012b-registry`, subagent `d1012b-plan`, `d1012b-l15a`, `d1012b-customs`, `d1012b-l15b`)

Đã làm (đã gộp vào main local `49324e0`, chưa push): `intentRegistry.js` để ý định mới không làm `chatbotController.js` dài thêm
(controller 2571 → 2529 dòng); `plan_event` (mục C nhóm 2), `customs_knowledge` (nhóm 1), L15 đủ sáu loại câu:
"X gọi tôi là gì", "có họ hàng với X không", "bên nội/ngoại", dâu rể theo chuỗi, chắt/cháu của người có tên, giỗ còn bao nhiêu ngày.
Chi tiết từng phần ở ba mục ngay dưới.

Số đo trên main: Backend 562 → 618 test; bộ chính 200/200 + hội thoại 21/21 (cả hai cờ); accent cờ tắt 208/219 → 312/322,
cờ bật 219/219 → 322/322; Quyền hạn 8/8 → 12/12; nhóm mới: Lên kế hoạch 16/16, Câu quan hệ mới 58/58, Phong tục 25/25.
check-file-size xanh; Frontend không đổi (test 256, lint 0 lỗi 14 cảnh báo).

**L14 bước 4 xong (nhánh `d1012c-l14-guard`):** `scripts/check-accent-strip.js` (CI, sau check-file-size) đếm dòng bỏ dấu
(`normalize('NFD')`, `normalizeText(`, `stripDiacritics(`, khoảng U+0300–U+036F) trong `src/modules/chatbot` ngoài
`text/vietnameseText.js`; chỗ cũ ở `scripts/accent-strip-allowlist.json` chỉ được giảm (`--update`). Ba bản `hasTone` giống hệt
nhau đã gom về `vietnameseText` (commit chỉ di chuyển). Đã gỡ hết (nhánh `d1012c-member-search`, `d1012c-strip-rest`): `memberSearchService` dùng `plainKey`, sáu file còn lại dùng
`vietnameseText.plainLower` (test so với các bản cũ, kết quả giống hệt). Danh sách cho phép giờ rỗng: mọi chỗ bỏ dấu mới trong
`src/modules/chatbot` ngoài `text/vietnameseText.js` làm CI đỏ.
L14 bước 5 (CLAUDE.md) đã làm cùng bước 2 và 4.

**L14 bước 2 xong (người dùng duyệt 10/12, nhánh `d1012c-l14-cleanup`):** đã xóa `relationshipQueryParser.js`, `intents/legacy/`,
`accentFirstFlag.js` (cờ `CHATBOT_ACCENT_FIRST`), `scripts/chatbot-parser-diff.js`, bước CI chạy parser cũ. Trước đó hai commit riêng:
`coreferenceResolver.js` đọc đại từ bằng parser có dấu (câu không dấu nhiều cách đọc thì thay tên để hỏi lại), và chuyển nguyên văn
`parseKinshipLookup` sang `intents/kinshipLookup.js`. `tests/chatbot.relationshipParser.test.js` chuyển sang parser có dấu.
Số đo: npm test 616 (bỏ 2 test chạy riêng parser cũ), bộ chính 200/200 + 21/21, accent 322/322, Quyền hạn 12/12.
Còn mở: ~10 file test vẫn đặt `process.env.CHATBOT_ACCENT_FIRST` trong vòng `['0', '1']` (nay không còn tác dụng, chạy hai lần
cùng kết quả) – dọn khi chạm tới các file đó (S). L14 bước 4 (CI cấm `normalize('NFD')`/`stripDiacritics(` ngoài
`text/vietnameseText.js`; còn chỗ bỏ dấu ở `memberSearchService.normalizeText`, `chatbotController.normalizeName`) – M.

**L14 bước 1 xong (người dùng duyệt 10/12, nhánh `d1012c-l14`):** cờ `CHATBOT_ACCENT_FIRST` bật mặc định (`0/false/off` để quay về bản cũ); CI chặn bộ accent ở `--min 322` + `Chuỗi quan hệ=13`, `Quyền hạn=12`; bản cũ chạy không chặn. Còn L14 bước 2 (xóa `relationshipQueryParser.js`, `intents/legacy/`, cờ, `chatbot-parser-diff.js` – commit riêng), bước 4 (CI cấm `normalize('NFD')`/`stripDiacritics(` ngoài `text/vietnameseText.js`), bước 5 (CLAUDE.md). Danh sách đã duyệt: `node scripts/chatbot-parser-diff.js` cho 13/440 câu khác nhau. 11 câu sai → đúng; "Mạ tôi là ai?" chỉ đổi
intent (cùng người); "con của cô ruột tôi…" mất chữ "ruột" trong câu "chưa tìm thấy" (chữ rơi ở đường find_relationship, không ở nhãn
của text/relationshipParser; đã thử sửa nhãn, không ăn nên hoàn tác).

| Việc còn mở (từ L15a – `d1012b-l15a`) | Công sức |
| --- | --- |
| ~~Nhãn chiều ngược của `describeKinship` lệch một đời~~ Xong ở lượt tự động 10/12 (tối). | M |
| ~~Hai người thông gia bị gọi "anh họ"; câu đo "A với B có họ hàng không"~~ Xong ở lượt tự động 10/12 (tối). | M |
| ~~`typingNormalizer` đổi "là chi" thành "là chị"~~ Xong ở lượt tự động 10/12 (tối) (câu có dấu; câu không dấu "la chi" để nguyên). | S |
| ~~"Bên ngoại của Trần Văn A"~~ Xong ở lượt tự động 10/12 (tối). | S |

**Bàn giao:** main local `49324e0`, chưa push. Worktree subagent ở `.claude/worktrees/agent-*` (nhánh đã gộp, có thể dọn).
Chặn: L14, R6, P1 chờ người dùng quyết. Nội dung 32 mục phong tục cần người am hiểu đọc soát.

## Mục C nhóm 1 – kho kiến thức phong tục `customs_knowledge` (nhánh worktree `agent-a94e808d81efe7452`)

Đã làm: kho 32 mục soạn sẵn (`Backend/src/modules/chatbot/customs/`), parser `intents/customs.js` (đứng thứ hai trong ORDER, chỉ nhận câu định nghĩa/kiến thức khớp trọn chủ đề trong kho), handler đăng ký ở `intentRegistry.js`; câu lễ tục ngoài kho nhờ LLM qua `platform/ai.js` (lời nhắc phong tục riêng, cache `chatbot.customsLlm`, bỏ câu có họ tên người). Bộ đo nhóm "Phong tục" 24/24 ở cả hai chế độ cờ.
Còn mở:
- Người trong nhóm (hoặc người am hiểu phong tục) đọc soát nội dung 32 mục, nhất là để tang (ngũ phục), cải táng, đích tôn; điều luật đã dẫn: Luật HN&GĐ 2014 Điều 3 khoản 18, Điều 5; BLDS 2015 Điều 645. **S**
- ~~Câu "Giỗ đầu của ông nội là ngày nào?" chưa tính ngày giỗ đầu theo ngày mất~~ Xong ở lượt tự động 10/12 (tối) (việc 13, `intents/firstAnniversary.js`, `firstAnniversaryHandler.js`). Chưa làm giỗ hết/đại tường (hai hay ba năm tùy vùng: cần người am hiểu quyết). **M**
- Chưa đo câu ngoài kho với Groq thật (`--llm`); chưa thêm câu phong tục vào `LLM_CASES`. **S**

## L15b – dâu rể theo chuỗi, chắt của người có tên, giỗ còn bao nhiêu ngày (nhánh worktree `agent-a5571f697f8c4c6b1`)

Đã làm: "Em dâu của bố tôi", "Em rể của mẹ tôi" (`intents/inLawChain.js` -> relationship_expression, graph trả lời);
"Chắt của cụ Đinh Công Thành gồm những ai?" khi cờ tắt (`intents/namedDescendants.js` + `namedDescendantsHandler.js`);
"Giỗ ông nội còn bao nhiêu ngày nữa?", "bao giờ đến giỗ bà nội" (`intents/anniversaryCountdown.js`, đếm ngày ở `anniversaryDates.js`).
Dữ liệu đo `inLaws` (biến thể họ Trần, clan 415). Nhóm "Câu quan hệ mới" thêm 33 câu (`casesL15b.js`), 58/58 ở cả hai cờ sau khi gộp L15a;
Sau khi gộp main a5b3abf: accent cờ tắt 278/289 → 312/322 (thêm "Chắt của Trần Văn Cả là ai?" ở nhóm Chuỗi quan hệ), cờ bật 289/289 → 322/322, Quyền hạn 12/12;
e2e chính 200/200, hội thoại 21/21; npm test 618; chatbotController 2538 → 2529 dòng.

| Việc còn mở | Công sức |
| --- | --- |
| "Em dâu của bố tôi" liệt kê cả vợ của em vợ của bố (mợ của người hỏi, nhãn ghi rõ "mợ của bạn"), "em rể của mẹ" cả chồng của em chồng: luật `co_sibling_in_law` gắn nhãn "chị/em dâu" và `matchKinshipLabel` nhận nhãn chưa rõ. Cần nhóm quyết có chỉ giữ dâu rể ruột không (đổi chung cho cờ bật). | S |
| "Cháu của ông X" gồm cả cháu gọi bằng ông (con của anh chị em) lẫn cháu nội ngoại; "chắt của Đinh Văn Hùng" ra chắt họ. Đúng theo nhãn đồ thị, chưa có cách hỏi riêng "cháu nội của X" khi cờ tắt ngoài đường cũ. | S |
| ~~"chút", "chít"~~ Xong ở lượt tự động 10/12 (tối); còn "chắt nội/chắt ngoại". | S |
| ~~"em re cua ma toi la ai"; "tên chi" (Trung)~~ Xong ở lượt tự động 10/12 (tối) (việc 12, việc 4). | S |

## Mục C nhóm 2 – lên kế hoạch sự kiện (`plan_event`, nhánh worktree `agent-ac3ac6b0847c30707`)

Đã làm: "Lên kế hoạch giỗ ông nội", "Lập kế hoạch họp họ cuối năm", "chuẩn bị giỗ <họ tên>", "kế hoạch mừng thọ/tảo mộ/giỗ tổ"
(`intents/planEvent.js`, `eventPlanHandler.js`, `eventPlanPerson.js`, `eventPlanFamily.js`, `eventPlanTimeline.js`; hàm ngày giỗ dời sang `anniversaryDates.js`).
Câu đo nhóm "Lên kế hoạch" 16/16 ở cả hai cờ (accent cờ tắt 208/219 → 224/235, cờ bật 219/219 → 235/235); e2e chính 200/200, hội thoại 21/21.

| Việc còn mở | Công sức |
| --- | --- |
| Chưa nhờ LLM (qua `platform/ai.js`) diễn đạt lại danh sách việc; hiện chỉ có bản dựng bằng luật. Nếu làm: kiểm tên/ngày/số trong câu LLM trả về khớp bản luật (lớp chặn bịa), sai thì dùng bản luật. | M |
| "Lên kế hoạch họp họ" chưa đọc sự kiện "Họp họ" đã có trong lịch dòng họ để lấy ngày (hàm `findEventsByKeyword` còn nằm trong chatbotController); "giỗ tổ" chỉ gợi ý chip "Giỗ tổ là ngày nào?". | S |
| ~~"giỗ cụ tổ/ông tổ" chưa gộp vào kế hoạch giỗ tổ~~ Xong ở lượt tự động 10/12 (tối) (việc 14). | S |
| Mâm tính 6 người/mâm (lệ miền Bắc); chưa theo vùng của dòng họ (`clanRegionRepository`). | S |

## Đợt 10/12/2026 – chatbot hỏi lại/người thân/bộ nhớ, ESLint 21 → 14 (nhánh `d1012-chat`, `d1012-fe`; subagent `d1012-be`, `d1012-fe-loader`, `d1012-q8`)

Đã làm (đã gộp vào main local, chưa push):
- `d1012-chat`: "ba toi sinh nam nao" hỏi lại cha/bà dạng cách gọi có câu chờ (`infoReadingChoice.js`), chọn "cha"/"2" trả lời câu gốc, nhớ trong hội thoại.
  Lỗi có sẵn khi cờ tắt: "Bà tôi sinh năm nào?" trả năm sinh của cha, "Cố tôi…" trả của cô (parser cũ bỏ dấu) → tin bảng từ xưng hô (`legacyMisread`).
  Thứ bậc chỉ một cách đếm có người nói rõ cách đếm (`kinOrderReadingNote`, gắn qua `settleTurnPayload`).
  Câu mới "<cách gọi> của <họ tên> + trường thông tin" (`intents/relatedInfo.js`, `relatedInfoTarget.js`): trước đây "Vợ Đinh Văn Lâm quê ở đâu?" trả quê của ông Lâm.
  "Còn vợ thì sao?" giữ phần hỏi của câu trước. Bộ nhớ hội thoại giữ `earlierPeople` (6 người, chỉ trong RAM). `--min-conversation` 17 → 20 (ci.yml, CLAUDE.md).
- `d1012-be`: chip chọn người khi đại từ không hợp (chỉ người đã có trong bộ nhớ), `selectCandidate` so khớp có dấu, câu đo "chị hai" (`datasetLeSisters.js`).
- `d1012-fe`: `npm run lint` quét cả tests/, dev/, vite.config.js (0 lỗi); dời hai hàm localStorage của FamilyTreeEditor (chỉ di chuyển).
  `d1012-fe-loader`: GenealogyAuditDialog (thân gắn lại mỗi lần mở, `hooks/useGenealogyAuditData.js`), ManagerGenealogy, UserFamilyTree tải qua `useAsyncData`.
  `d1012-q8`: Q8-2/Q8-3 đã sửa từ trước (`a97273a`, `4f42b76`, `3bbeb5b`); bỏ prop `role` thừa ở route kỷ niệm, thêm test, PHAN_QUYEN.md cập nhật.

Số đo trên main: Backend 540 → 562 test; e2e chính 200/200 + hội thoại 17/17 → 21/21 (cả hai cờ); accent cờ tắt 185/196 → 208/219, cờ bật 196/196 → 219/219, Quyền hạn 6/6 → 8/8;
check-file-size xanh (đã `--update`); Frontend lint 0 lỗi, 21 → 14 cảnh báo, test 254 → 256, build OK.

| Việc còn mở | Công sức |
| --- | --- |
| ~~"Vợ của bác Bình sinh năm nào?"~~ Xong ở lượt tự động 10/12 (tối). "Vợ của ông ấy sinh năm nào?" chạy đúng trong hội thoại (bước thay đại từ); không có ngữ cảnh thì vẫn không hiểu (đúng). | S |
| `earlierPeople` không dựng lại từ lịch sử khi khởi động lại (chỉ lượt gần nhất như cũ). | S |
| Chưa đo lượt chọn "1"/"2" sau câu hỏi lại "chị hai": lựa chọn Nam/Bắc lưu theo tài khoản làm lệch các câu đo sau cùng tài khoản; cần tài khoản riêng cho câu đo. | S |
| `UserFamilyTree.jsx` còn 1 cảnh báo set-state-in-effect (khôi phục khóa sửa tạm); sửa cần đổi luồng quyền/hết hạn. FamilyTreeEditor.jsx còn 13 cảnh báo. | M |
| Chưa thử trên trình duyệt: GenealogyAuditDialog (mở lại thì lịch sử/quy tắc trống tới khi tải xong), ManagerGenealogy, UserFamilyTree (đổi ngôn ngữ không tải lại cây); bốn tình huống Q8 ở mục Q-8. | S |
| Cờ tắt còn trượt "Chồng của bà tôi là ai?", nhóm Chuỗi quan hệ 4/13 (parser cũ); hết khi bật cờ ở L14 (chờ người dùng duyệt). | – |

**Bàn giao:** main local chưa push. Worktree của subagent ở `.claude/worktrees/agent-*` (nhánh đã gộp, có thể dọn). Chặn như cũ: L14, R6, P1 chờ người dùng quyết.

## Đợt 08/12/2026 (c) – L12 phần còn lại: "mợ" nói rõ cách hiểu, "ba toi" ở nhánh thông tin, "anh/chị hai" theo vùng (nhánh `d0812c-vung`)

Đã làm: "mợ" chưa rõ vùng mà chỉ một nghĩa có người thì vẫn trả lời (luật L10) nhưng mở đầu "Tôi hiểu "mợ" là mẹ…; gia phả chưa ghi nhận mợ theo nghĩa vợ của cậu" (`regionalReadingNote`). Chọn nói rõ thay vì hỏi lại: chỉ còn một lựa chọn có người nên hỏi lại không thêm thông tin, nhất quán với thứ bậc một cách hiểu; không lưu theo tài khoản vì người dùng chưa chọn.
"ba toi sinh nam nao" / "ba cua toi que o dau": nhánh thông tin người hỏi lại cha/bà ở cả cờ tắt (cách đọc lấy từ `splitKinshipTerms`, không bỏ dấu thêm) và cờ bật (trước đây liệt kê ba người). "anh/chị hai" bỏ khỏi `SOUTH_KIN`: theo vùng dòng họ / lựa chọn đã lưu / hỏi lại như "chú năm"; câu có tía/má… vẫn đếm kiểu Nam. Dữ liệu họ Lê thêm anh ruột Hiếu (1984), Hưng (1987) của Tâm.
Bộ accent: cờ tắt 178/190 → 185/196 (Phương ngữ 26/27 → 32/33, Chuỗi quan hệ 3/13 → 4/13), cờ bật 190/190 → 196/196. Bộ chính 200/200 + 7/7. Backend 534 → 538.

| Việc còn mở | Công sức |
| --- | --- |
| ~~Thứ bậc chỉ một cách hiểu có người (vd "anh ba" ở họ Lê chưa rõ vùng ra Hưng theo cách đếm Nam) vẫn trả lời không kèm câu nói rõ cách hiểu như "mợ".~~ Xong ở `d1012-chat`. | S |
| ~~Câu hỏi lại "ba toi sinh nam nao" chưa lưu pending~~ Xong ở `d1012-chat`. | S |
| ~~"chị hai" chưa có câu đo hai cách hiểu~~ Xong ở `d1012-be` (nhánh worktree của subagent): biến thể `leSisters` (bản sao họ Lê, người hỏi Lê Thị Na, chị ruột Lan thứ 1, Liên thứ 2) + bản Nam/Bắc; 3 câu đo Phương ngữ. Chưa đo lượt chọn "1"/"2" sau câu hỏi lại vì lựa chọn lưu theo tài khoản sẽ ảnh hưởng các câu đo sau cùng tài khoản. | S |
## Đợt 08/12/2026 (c) – L13 ngữ cảnh hội thoại có dấu (nhánh `d0812c-l13`)

Đã làm: đại từ viết bằng mẫu có dấu ở `conversationPronouns.js` (ông/bà/cụ/cố/anh/chị/cô/ba ấy, người đó, "của họ"); câu có dấu phân biệt "bà ấy"/"ba ấy", "cô ấy"/"cố ấy";
xét giới tính và đời (cố ấy: hơn người hỏi ≥ 3 đời, cụ ấy: ≥ 2), không hợp thì hỏi lại (`PRONOUN_MISMATCH`). Câu nối qua `pattern` trong `conversationFlowService.js` ("còn vợ thì sao", "vậy …", "thế còn …").
`coreferenceResolver.js` nhận đại từ qua mẫu có dấu ("họ Đinh" không còn là đại từ). 10 lượt đo ở `scripts/chatbot-e2e/conversationAccent.js`.
Số đo: bộ chính 200/200, hội thoại 7/7 → 17/17 (cờ tắt và bật); accent 178/190 cờ tắt, 190/190 cờ bật, Quyền hạn 6/6 (không đổi). Backend 534 → 540 test.
**Ngưỡng mới:** `--min-conversation 17` (ci.yml đã nâng); Lead cập nhật dòng kiểm tra trong `CLAUDE.md`.

| Việc còn mở | Công sức |
| --- | --- |
| ~~Bộ nhớ hội thoại chỉ giữ người vừa hỏi và người trong câu trả lời trước~~ Xong ở `d1012-chat` (`earlierPeople`). | M |
| ~~Hỏi lại vì đại từ không hợp chưa có chip chọn người~~ Xong ở `d1012-be` (nhánh worktree của subagent): chip là người trong bộ nhớ hội thoại (tối đa 5), câu chờ `ambiguous_person` có `pronoun`; chọn "1"/chip/tên thì hỏi lại câu gốc với tên đã chọn và ghim người (`turn.forced`). | S |
| ~~"Còn vợ thì sao?" sau câu hỏi ngày sinh trả lời vợ là ai~~ Xong ở `d1012-chat`. | S |
| ~~Câu nối không dấu ("con vo thi sao") cho ra câu trộn "vo của …"~~ Xong ở lượt tự động 10/12 (tối) (việc 11); "con ba thi sao" (ba hai nghĩa) vẫn đoán "cha". | S |
| "Cô ấy" chỉ xét giới tính (đại từ chung), "bà ấy/ông ấy" không xét đời; xem lại nếu người dùng thấy lạ. | S |
| ~~`selectCandidate` còn bỏ dấu~~ Xong ở `d1012-be` (nhánh worktree của subagent): đi qua `chooseOption` (so khớp ba mức của `text/vietnameseText`); `stripDiacritics` đã xóa khỏi `conversationFlowService.js`. | S |
## Đợt 08/12/2026 (c) – i18n managerService, ESLint 34 → 21 (nhánh `d0812c-fe`)

Đã làm: hai chuỗi lỗi còn lại của `api/managerService.js` qua `tree.apiErrors.requestFailed/relationSaveCancelled`. ESLint 0 lỗi / 34 → 21 cảnh báo (ArchivedMembersDialog, ClanFundPage, MembersPage sang `useAsyncData`; RelationSelectDialog, ManagerGenealogy tính lúc render; deps ở FamilyTreeEditor, GeneralPosts; bỏ hàm chết ở TimeCapsulePage). Frontend 254 test, build OK.

| Việc còn mở (21 cảnh báo) | Công sức |
| --- | --- |
| `FamilyTreeEditor.jsx` 15 cảnh báo (setState trong effect 381/481/602/611/694/1535, useMemo không inline 455, Date.now lúc render 459, preserve-manual-memoization 1281/1690/2422, deps 1530 `confirm/people`): để lại vì file ~4.000 dòng, sửa dễ đổi hành vi kéo/lưu bố cục. Thêm `people` vào deps 1530 sinh cảnh báo mới ở 1321. | M |
| ~~`FamilyTreeEditor.jsx` 1940/1947/1964: `clearFamilyTreeLocalStorage` khai báo sau chỗ dùng~~ Xong ở `d1012-fe` (commit chỉ di chuyển). | S |
| `GenealogyAuditDialog` 55: reset tab/thông báo khi mở + `loadAudit`; sửa theo kiểu tính lúc render làm file dài thêm, nên tách loader sang `useAsyncData`. | S |
| `ManagerGenealogy` 93/162, `UserFamilyTree` 75/176: loader đặt nhiều state (cây, layout, clan, khóa sửa); chuyển sang `useAsyncData` cần gom state. | M |

## Đợt 08/12/2026 (b) – L12 từ khác nghĩa theo vùng, lỗi "Bố của tôi sinh năm nào?" (nhánh `d0812b-chat`)

Đã làm: "Bố/Ba/Mẹ/Ông nội **của** tôi sinh năm nào / quê ở đâu" trả lời trường thông tin (`intents/selfOf.js`; trước đây `parsePersonInfo` bỏ câu khi tên còn chữ "của").
L12: `text/lexicon/regionalSenses.js` ("mợ" = vợ của cậu ở Trung/Nam, miền Bắc có cả nghĩa mẹ nên vẫn hỏi lại; thứ bậc số Nam/Bắc, miền Trung không suy ra), vùng ghi rõ trong `clans.genealogy_policy` đọc qua `clanRegionRepository.js`, chọn và nhớ ở `regionalChoice.js` (khóa `regional_term:mợ`, `kin_order_interp` trong `chatbot_preferences`).
Bộ accent: cờ tắt 166/178 → 178/190, cờ bật 178/178 → 190/190; nhóm Phương ngữ 18/19 → 26/27, Ý định có dấu 28/29 → 32/33. Bộ chính 200/200 + 7/7. Backend 534/534.

| Việc còn mở | Công sức |
| --- | --- |
| ~~"anh hai/chị hai" luôn hiểu theo miền Nam~~ Xong ở `d0812c-vung`. | S |
| ~~"Mợ tôi" chỉ một nghĩa có người trả lời không nói rõ~~ Xong ở `d0812c-vung` (nói rõ cách hiểu). | S |
| ~~"ba cua toi sinh nam nao" chưa hỏi lại ở nhánh thông tin người~~ Xong ở `d0812c-vung`. | S |
| Câu đo "X của tôi" chỉ ở bộ accent; bộ chính (`chatbot-e2e-check.js`) đã chạm giới hạn cỡ file nên chưa thêm. | S |

## Đợt 08/12/2026 – L12 phương ngữ ba miền, phần lexicon (nhánh `d0812-l12`)

Đã làm: thêm cách gọi có dấu vào `text/lexicon/kinship.js` (bọ, u, tía má, bọ mạ, thầy u, thầy bầm, mệ, ôn, ông sơ, bà sơ; mệ/ôn/u/bọ mạ/thầy u chỉ nhận ở câu có dấu);
bảng vùng `text/lexicon/regions.js` (north/central/south, trùng tên vùng của `clans.genealogy_policy`); nhóm đo "Phương ngữ" 19 câu (`scripts/chatbot-e2e/casesDialect.js`):
cờ tắt 10/18 → 18/19, cờ bật 11/18 → 19/19. Các nhóm khác giữ nguyên. Cách gọi noPlain không còn là đích thêm dấu khi trùng từ khác ("me" vẫn là mẹ); "bỏ, bò, bó, ủ, ồn, ổn, mê" vào KEEP_WORDS.

| Việc còn mở | Công sức |
| --- | --- |
| ~~Từ cùng chữ khác nghĩa theo vùng: hỏi lại một lần rồi nhớ theo tài khoản.~~ Xong ở `d0812b-chat` (trừ "anh hai", xem trên). | M |
| Gộp `regionalKinshipProfile.js` và phần vùng miền của `typingNormalizer.js` về `text/lexicon/regions.js`. Chưa làm. | M |
| Cờ tắt: "O tôi là ai?" chưa hiểu (parser cũ). Hết khi bật CHATBOT_ACCENT_FIRST (L14). | S |
| ~~Lỗi chung: "Bố/Ba **của** tôi sinh năm nào?" trả lời quan hệ.~~ Xong ở `d0812b-chat`. | S |
| Thêm ả, eng (Nghệ Tĩnh), anh hai/chị hai (Nam) khi bộ dữ liệu đo có anh chị ruột của người hỏi. | S |

## Kết quả đợt 01/12/2026

| Mốc trên main | Phần đã gộp |
| --- | --- |
| `141a782` (`d0112-gop`) | L10 hỏi lại có nhớ, E7.4 nền cache/AI, Q-5/Q-6 bảng quyền và bộ kiểm ma trận, Q-7/K9 cấu hình CI và giới hạn mã, thiết kế K2/K7, Q-8/Q-9 tài liệu phân quyền. |
| `96835e2` | L11 sửa lỗi gõ, K1–K3 bộ thành phần `ui-*` và trang xem thử, cây 390 px, bản sửa Q8-1/Q8-4/Q8-5. Xem [tài liệu phân quyền](PHAN_QUYEN.md). |

**Số đo tại `96835e2`.** Theo kết quả bàn giao, Backend 482/482, bộ chatbot chính 199/199 và hội thoại 7/7. Kiểm tra kích thước file xanh với 29 file trong danh sách ngoại lệ. Frontend lint 0 lỗi và 112 cảnh báo, test 201/201, build đạt, `check:css` ghi nhận 1.793 mã hex. Chạy lại bộ accent trên dữ liệu giả với `CHATBOT_ACCENT_FIRST=0` cho **148/159**, khác số 152/159 trong bàn giao. Chạy lại với cờ bật đạt **159/159**.

| Trạng thái | Việc còn lại |
| --- | --- |
| Đang làm hoặc chờ QA | `d0112-l10-sua` (hỏi lại), `d0112-fe-sua` (Q8-2/Q8-3), `d0112-q8-6` (quyền sửa/xóa bảng tin), `d0112-cay-390b` (cây trên màn hẹp). |
| Bị chặn | Migration L10 chưa chạy trên MySQL do thiếu tài khoản `cap2_test`. Chưa chạy job CI tích hợp trên GitHub vì các commit chưa được push. L14 chờ người dùng duyệt danh sách khác biệt trước khi bật cờ mặc định. |
| Còn mở | Cache trong `authMiddleware` và bộ nhớ lựa chọn trong hội thoại chưa chuyển sang cache chung. Cây 390 px chưa thử trên điện thoại thật. Cần chạy `npm run check:css -- --update` sau khi xác nhận số mốc CSS. |

### Việc dở do hết hạn mức (22:30 01/12)

Các bot Codex (Backend 2, Frontend 2, BA, UI/UX) hết hạn mức tới 02:56 ngày 02/12. Việc chuyển sang các bot Sonnet.

| Nhánh | Commit | Tình trạng |
| --- | --- | --- |
| `d0112-l10-sua` | `6f525be`, `9ff488a`, `6041977` (Backend 2) | Review chéo FAIL, đã sửa ở `a88814c` (Backend Sonnet), chờ QA. |
| `d0112-fe-sua` | `75e9907`, `a97273a`, `3bbeb5b` (Frontend 2) | Review FAIL vì nút Reopen dialog mở nhầm biểu mẫu và 3 file cũ dài thêm. Frontend Sonnet đang sửa. |
| `d0112-q8-6` | `4f42b76` (Backend 2, `can_modify`) | Chờ review chéo. |
| `d0112-cay-390b` | `0a393d5` (Frontend 2) | Cần gộp `d0112-fe-sua` mới vào. |

`main` local đang ở `96835e2`.

### Đề xuất đợt kế tiếp

| Ưu tiên | Hạng mục | Người phù hợp |
| --- | --- | --- |
| 1 | Hoàn tất Q-8 và Q-7. Kiểm quyền sửa/xóa bảng tin từ API tới giao diện và xác nhận job MySQL chạy cô lập dòng họ khi có CI. | Backend và Frontend Codex, QA |
| 2 | Hoàn tất E7.4 và xác minh migration L10 trên `cap2_test` khi có tài khoản. Giữ hành vi phiên đăng nhập và mạch hỏi lại khi chuyển cache. | Backend Codex |
| 3 | K4 sau khi duyệt ảnh K3. Chuyển trang xác thực và ba layout sang bộ thành phần dùng chung, kiểm bàn phím và màn hẹp. | Frontend Codex |
| 4 | L12–L13. Bổ sung phương ngữ và ngữ cảnh hội thoại, đo riêng từng nhóm trước khi trình danh sách khác biệt cho L14. | Backend Codex |
| 5 | R9 sau khi xác minh cây 390 px trên điện thoại thật. Kiểm đường nối bám thẻ khi kéo. | Frontend Codex |

## Đợt 01/12/2026 – kế hoạch (đợt 22 của mục J: K1–K3 + L10, xen E7.4 và Q-5..Q-9)

Lead chia việc, mỗi người một nhánh `d0112-*` và một worktree ở `../CAP2-wt/d0112-*`; Lead xem mã, chạy "Kiểm tra trước khi xong",
QA xác nhận rồi mới gộp vào main ở local (không push). Hai nhánh cũ chưa gộp được nhặt lại: `worktree-agent-a538ee…` (K1, 2 commit)
và `worktree-agent-a3101e…` (Q-5, 3 commit); phần tách `clarificationResponses.js` chưa commit ở `worktree-agent-a9f5ff…` đưa vào L10.

| Hạng mục | Việc | Nhánh | Ai | Xong khi |
|---|---|---|---|---|
| L10 | Hỏi lại có dấu và có nhớ: dạng hỏi lại chung `{kind, question, options[{id,label,hint}]}`, chọn bằng số/chữ có dấu/chip qua `sameAt`; câu chờ trả lời và lựa chọn lưu DB (migration `chatbot_pending_clarifications`, `chatbot_preferences`) qua repository thay `Map` | `d0112-l10-hoi-lai` | Backend | Nhóm "Không dấu mơ hồ" giữ/đạt ngưỡng; test DB giả: khởi động lại giữa câu hỏi lại và câu trả lời vẫn tiếp tục |
| E7.4 | `src/platform/cache.js`, `platform/ai.js`; chuyển các `Map` cache cấp module trong `modules/` (trừ phần L10 đụng) sang `platform/cache.js` | `d0112-e74-platform` | Backend | Không còn `new Map()` cache cấp module trong `modules/` (trừ danh sách ghi rõ); số đo giữ nguyên |
| Q-5 | Bảng quyền `config/permissions.js` + `can(user, action)`; thay phép so `role_id`/`role_name` rải rác, mỗi module một commit | `d0112-q5-bang-quyen` | Backend | Không còn `role_id === <số>` ngoài `config/` |
| K1–K3 | K1 (nhặt lại), K2 bộ thành phần `shared/components/ui/*`, K3 trang `dev/ui-preview.html` + `dev/ui-shots.sh`, ảnh `docs/anh/ui-K3/` | `d0112-k1-k3-ui` | Frontend (thiết kế: UI/UX) | Đủ trạng thái, đi bằng bàn phím, test hàm thuần; ảnh 390x844 và 1280x800 |
| K9 (phần 1), Q-7 | `Frontend/dev/check-css-budget.mjs` + `dev/css-budget.json` (hex ngoài `tokens.css`, class nút/modal mới), script đếm dòng Backend (file > 400 chỉ được giảm), nối vào `ci.yml`; job CI chạy `tests-integration` trên MySQL container | `d0112-k9-ci` | DevOps | Script chạy local ra số mốc; CI chưa chạy trên GitHub (không push) |
| Q-8, Q-9 | Soát Frontend: bảng route × vai trò; `docs/PHAN_QUYEN.md` | `d0112-q89-phan-quyen` | BA | Người mới đọc một file là biết ai được làm gì |
| L11 | Lỗi gõ và chính tả: `text/lexicon/typos.js`, hàm trong `text/repair.js` (Telex/VNI chưa chuyển, lẫn phụ âm vùng, lẫn âm cuối, viết tắt chuyển từ `typingNormalizer.js` sang lexicon – commit di chuyển riêng, dính chữ); ghi `meta.repairs`; nhóm đo "Lỗi gõ" | `d0112-l11-loi-go` | Backend 2 | Nhóm "Lỗi gõ" ≥ 80%; 30 câu phương ngữ/teencode và 25 câu gõ thực tế giữ nguyên; `typingNormalizer.js` ngắn đi |
| Cây 390px | Cây mở ở 390px không bị cắt hai bên, tên không xuống dòng ở chế độ Chi tiết (hàm thuần ở `features/tree/model/`, CSS chỉ ở TreeCard*.css); chụp lại ảnh mẫu `docs/anh/` (nhãn đời ẩn, thanh công cụ mới) | `d0112-cay-390` | Frontend 2 | `tests/fixtures/treeSceneUpdate.js` chạy lại, ghi lý do; ảnh 390x844 và 1280x800 mới |
| Thiết kế K2/K7 | Đặc tả trạng thái, cỡ, màu (chỉ biến), bàn phím cho K2; phác K7 (InfoCard, PersonHoverCard, DataTable) | `d0112-thiet-ke-k2-k7` | UI/UX | `docs/thiet-ke/K2_K7.md` |

Không làm đợt này: L14 (chờ người dùng duyệt bật cờ), K7 phần mã (sau khi duyệt ảnh K3), migration trên DB thật.

## Đợt 26/11/2026 – Q-3, Q-4, K6, L7–L8 (ba subagent song song, gộp vào main)

Đã làm:
- **Q-3:** route bí danh `/api/people`, `/api/families`… chuyển từ `server.js` sang `genealogy/tree.routes.js` (commit chỉ di chuyển), rồi dùng chung mảng middleware có schema với `/api/manager/...` (`genealogy/treeRouteChains.js`). Lỗ thật: bí danh trước đây không kiểm đầu vào. Frontend không gọi bí danh nào. Bỏ bản trùng `POST /api/manager/tree/layout/batch` trong `server.js` (539 → 463 dòng). Test `genealogy.treeAliasRoutes.test.js` (12).
- **Q-4a:** khóa sửa giới hạn có hai lỗ, đã vá: `PATCH /families/:familyId` đổi được cha/mẹ/con sang người ngoài phạm vi (nay `update_family` bị cấm với khóa giới hạn); lưu bố cục (`people/layout`, `tree/layout/batch`) lấy `clan_id` client gửi nên ghi đè được bố cục dòng họ khác (nay dùng dòng họ của khóa). Test `genealogy.editKeyScope.test.js` (9; 4 đỏ trước khi vá).
- **Q-4b:** `process-due` vốn đã chặn member; lỗ là manager một họ kích hoạt gửi ghi âm đến hạn của mọi họ. Nay chỉ admin. Test `voice.processDue.test.js`.
- **K6:** chat AI kiểu cổ điển pha hiện đại: đầu đỏ son + vạch vàng, thẻ quan hệ như trang sổ gia phả, chip gợi ý/hỏi lại có gợi ý năm sinh · đời, nút "Sao chép", khung chờ dạng skeleton; bỏ 17 mã hex riêng của chat. `AIChat.css` tách ba file, `MessageBubble.jsx` tách ba thành phần (commit chỉ di chuyển). Ảnh 390x844 và 1280x800 ở `docs/anh/k6-chat/`; trang xem thử `Frontend/dev/chat-preview.html`, chụp lại bằng `Frontend/dev/chat-shots.sh`.
- **L7–L8:** `intentParserService.js` 778 → 87 dòng; 27 parser tách vào `chatbot/intents/{identity,events,family,kinship,stats,person}.js`, bản cũ ở `intents/legacy/`. 26/27 parser đọc chữ có dấu khi bật `CHATBOT_ACCENT_FIRST` (`intents/accentMatch.js` bọc `text/pattern.js`, luật "câu trộn" ở L0); cờ đọc ở một chỗ `accentFirstFlag.js`. Hết nhầm "giờ"/"giỗ", "chị"/"chi", "còn"/"con", "Nhà thơ"/"nhà thờ"; tên giữ dấu ("ai tên Hòa" ra Phạm Thị Hòa, không ra Nguyễn Thị Hoa). Bộ có dấu thêm nhóm "Ý định có dấu" (29 câu). Test `chatbot.intentsAccent.test.js`, `chatbot.intentAccentMatch.test.js`.
- **Số đo trên main sau khi gộp:** Backend 434/434; bộ chính 199/199, hội thoại 7/7; bộ có dấu 127/138 cờ tắt, 138/138 cờ bật; Frontend 169/169, lint 0 lỗi (112 cảnh báo như cũ), build qua.

Còn mở:
- K1–K3 còn mở tại mốc 26/11 và đã được gộp ngày 01/12. K6 tạo bộ CSS tối thiểu `Frontend/src/styles/ui/` (`ui-btn`, `ui-chip`, `ui-input`, `ui-skeleton`), mới chỉ chat nạp; xem kết quả K2 ở mục 01/12.
- ~~Ở 390px nút 👍/👎 xuống dòng~~: đã sửa 26/11, nhãn nút "Xem trên cây" ẩn dưới 480px (còn biểu tượng, có `aria-label`); chưa chụp lại ảnh 390x844.
- Chưa có ảnh "trước" của chat cũ (README ở `docs/anh/k6-chat/` ghi cách chụp từ commit trước K6). **S**
- L8 còn `parseKinshipLookup` (mẫu đuôi câu viết hai lần); `TITLE_WORDS`, `NOT_A_NAME`, `nameBeforeField` còn mẫu viết hai lần vì parser cũ dùng chung. Xóa `intents/legacy/` và công tắc cờ khi duyệt L14. **M**
- **Chờ người dùng duyệt bật cờ mặc định (L14):** `node scripts/chatbot-parser-diff.js` cho 12/344 câu khác nhau; mọi khác biệt ở bộ có dấu là sai → đúng, một câu bộ chính chỉ đổi chữ ("cô ruột" thành "cô").
- ~~Voice lưu `error.message` thô~~: đã kiểm 26/11, không endpoint nào trả `voice_recording_recipients.error_message` cho client (`vrr.*` chỉ dùng trong hàm xử lý đến hạn, trả số đếm); chỉ lưu nội bộ. Hai endpoint trả `error_message` là của bảng `recordings`, chưa kiểm nội dung ghi vào đó. **S**
- ~~`updateFamilyAPI` không ai dùng~~: đã xóa 26/11 (và dòng trong `Frontend/README.md`).
- Nút xóa dòng họ ở trang admin dùng đúng chuỗi `admin.genealogy.messages.deleteTitle` (sửa 26/11).

## Đợt 25/11/2026 – Sửa 8 điểm Astra ở S2–S3 (nhánh `s4-thu-trinh-duyet`)

Đã làm: phiên bản đồ thị trợ lý tính từ dữ liệu cây (`chatbot/graphVersion.js`, TiDB không có trigger); migration
`2026_11_25_fund_tables_upgrade.sql` đưa DB dựng từ init.sql cũ lên (cột quỹ, `event_id`/`person_id` cho NULL); `npm run migrate`
giữ `GET_LOCK`, chạy lại được sau lỗi giữa file, ghi qua `process.stdout.write`; `.env.local.example`/README: kiểm chứng chỉ TiDB,
tài khoản DB riêng cho `cap2_test`. Còn mở:

- Chưa tạo tài khoản `<prefix>.cap2_test` trên cụm (người quản trị cụm chạy 2 câu SQL trong README), `.env.local` vẫn dùng tài khoản cũ. **S**
- ~~Dấu vân tay đồ thị không gồm `person_aliases` / chính sách dòng họ~~: 26/11 đã thêm `clans.genealogy_policy` (vùng miền xưng hô nằm trong đồ thị đệm) vào bản mở rộng của dấu vân tay. `person_aliases` không cần vì tìm tên đọc thẳng DB. Câu SQL mới chưa chạy trên DB thật (chỉ test giả lập); lần chạy `npm run migrate`/e2e đầu trên `cap2_test` là lần kiểm đầu tiên. Nếu lỗi cột, mã tự lùi về bản gốc.
- ~~`relationship_cache` chỉ được ghi, không ai đọc~~: đã bỏ phần ghi (`persistRelationshipCache` trong `relationshipEngine.js`) 26/11; đã có `pathCache` trong bộ nhớ. Bảng vẫn còn trong schema, bỏ bảng cần một file migration. **S**

## Đợt 25/11/2026 – S4: bộ thử trình duyệt (nhánh `s4-thu-trinh-duyet`)

Đã làm: thư mục `e2e/` (Playwright, Chromium), chạy bằng `npm run test:e2e` ở gốc repo; job `e2e` trong CI dùng MySQL 8 trong container,
`npm run migrate` dựng schema. Dữ liệu: `Backend/scripts/e2e-seed.js` (3 tài khoản `e2e_*@example.test`, dòng họ "E2E Họ Thử" 5 người;
dừng nếu `DB_NAME` trống hoặc `defaultdb`, hoặc DB đang nối khác `DB_NAME`). LLM giả `e2e/fake-llm.mjs` giả API Groq qua `GROQ_BASE_URL`,
không sửa mã backend. Luồng phủ: đăng nhập admin/manager/member (+ sai mật khẩu), mở cây, toàn màn hình (vị trí fixed, phủ cửa sổ, thoát bằng nút
và Esc), trang quản lý gia phả của admin, AI điền form sự kiện rồi lưu. Đã thử đưa lại hai lỗi 15/11 (toàn màn hình, trang admin sập): test bắt được cả hai.
Chạy trên `cap2_test`: 9/9 (gồm một test "lỗi đã biết" dưới đây). Còn mở:

- ~~Nút chat AI đè nút "Toàn màn hình" ở 1280x800~~: đã sửa 25/11 (cụm zoom và nút (+) nâng lên khi trang có khung chat); đã gỡ `test.fail()`.
- Job `e2e` chưa chạy trên GitHub (chưa push): schema chưa thử trên MySQL 8 thật (chỉ TiDB), lần chạy CI đầu là lần kiểm đầu tiên. **S**
- LLM giả chỉ trả lời "AI lập kế hoạch sự kiện"; chưa giả lỗi 429 / câu trả lời bị cắt (lỗi 15/11 thứ ba vẫn chỉ có unit test `chatbot.groqFallback`). **S**
- Chưa phủ: điện thoại 390x844, trợ lý chat, xuất ảnh cây, sửa cây. **M**

## Đợt 25/11/2026 – S2, S3: DB thử và schema dựng lại được từ repo (nhánh `s2s3-db-thu-va-schema`)

Đã làm: `database/schema/` nay đủ 48 bảng như DB thật (`init.sql` 23 bảng lõi gồm gói cước, quỹ, `password_reset_tokens`; `02_modules.sql`,
`03_modules.sql`; `04_seed.sql` có ba vai trò và gói `FREE`). DDL lấy từ cấu trúc DB đang chạy (chỉ cấu trúc, không dữ liệu), viết lại hợp TiDB:
khóa chính và `AUTO_INCREMENT` nằm trong `CREATE TABLE` (bỏ `ALTER ... ADD PRIMARY KEY` / `MODIFY ... AUTO_INCREMENT`), cột `spouse_a_id`/`spouse_b_id`
là generated `VIRTUAL` trong `CREATE TABLE families`, mọi bảng `IF NOT EXISTS`. `npm run migrate` chạy `database/schema/*.sql`, rồi file
`database/migrations/*.sql` mới hơn mốc 15/11 (ghi ở bảng mới `schema_migrations`), rồi `ensure*()`. Đã dựng `cap2_test` từ trống hai lần:
31/31 ensure, 49 bảng (48 + `schema_migrations`), cột/kiểu/index khớp DB thật. README có mục "Database thử". Test: `tests/schema.sqlFiles.test.js`. Còn mở:

- Các file migration cũ (đến 15/11) không chạy nữa, chỉ giữ làm lịch sử; file trigger `2026_05_28_02_chatbot_graph_version_triggers.sql` không áp được
  trên TiDB nên `family_graph_versions` không tự tăng khi sửa cây (cần kiểm bộ nhớ đệm đồ thị trợ lý có dựa vào nó không). **S**
- Gói `FREE` mẫu đặt `account_limit = 20` (số giả định; DB thật có gói FREE do admin tạo, chưa đối chiếu giới hạn tài khoản). **S**
- Chưa thử Docker MySQL (máy không có Docker): `init.sql` có khóa ngoại tới bảng ở `02_`/`03_`, dựa vào `FOREIGN_KEY_CHECKS = 0`. **S**
- `ensure*()` vẫn còn trong `src/modules` (E7.9 bản đầy đủ chưa làm). Khi DB thật đổi cấu trúc, sinh lại `database/schema/` cho khớp. **M**

## S6 quy tắc mật khẩu (25/11/2026, nhánh `s6-quy-tac-mat-khau`)

Đã làm: quy tắc chung ở `Backend/src/shared/validation/passwordPolicy.js`: tối thiểu 8 ký tự, có chữ và số, không trùng email
(cả phần trước @) hay tên đăng nhập. Lỗi trả `code: 'WEAK_PASSWORD'` kèm `reason`. Áp ở đăng ký, đăng ký dòng họ kèm Manager,
admin tạo dòng họ kèm Manager, admin tạo Manager, admin tạo tài khoản, admin đặt mật khẩu hộ, manager tạo thành viên kèm tài khoản,
manager đặt mật khẩu hộ, tạo tài khoản khi thêm/sửa người trên cây, nhận lời mời, đặt lại mật khẩu bằng mã, tự đổi mật khẩu.
Đăng nhập không áp quy tắc, nên tài khoản cũ có mật khẩu yếu vẫn vào được. Giao diện có bản sao quy tắc ở `Frontend/src/shared/utils/passwordPolicy.js`
(lỗi đi qua `shared.passwordPolicy.*`), có test so khớp hai bản. Mọi form đặt mật khẩu đều kiểm phía giao diện, kể cả form tài khoản
của admin và manager, form trên cây. Lỗi `WEAK_PASSWORD` từ API hiện qua i18n: `friendlyErrorMessage` đọc `reason` ở `error.data`,
`api/authService` và `api/adminService` nay gắn thân phản hồi vào lỗi. Tự đổi mật khẩu và manager đặt hộ không còn `trim()` mật khẩu mới.
Còn mở:

- **Việc của anh Quyết:** tự đổi mật khẩu hai tài khoản tạo ngày 15/11 trên DB thật. **S**
- Chưa thử trên trình duyệt.

## Đợt 25/11/2026 – Giao diện thanh công cụ cây và chọn cây đang xem

- Thanh công cụ máy tính chia ba cụm: tìm người | xem cây nào + Tổng quan/Chi tiết | Thêm người, Xuất ảnh, Bố cục ▾, ⋯.
  Nút phụ có chữ (dưới 1180px chỉ còn icon). Tự sắp xếp, Lưu bố cục và nhóm "Bố cục" cũ gom vào menu "Bố cục";
  "Xoá bố cục nháp" có màu cảnh báo; menu ⋯ ngắn lại nên không còn bị cắt. Tiêu đề nhóm menu viết thường.
- Chọn cây (`TreeToolbarParts/TreeViewPicker.jsx`, thay `TreeViewModeSelector.jsx`): hai lựa chọn "Cả dòng họ" / "Theo một người"
  (ghi rõ là tổ tiên, con cháu, vợ chồng), danh sách người hiện sẵn theo đời, gõ để lọc; nút ghi "Theo: <tên>" và có nút × về cả dòng họ.
- Điện thoại: nút chọn cây nằm cạnh "Tìm người" ở trên cùng; bảng "Xem cây" gồm cả Tổng quan/Chi tiết; bỏ "Tìm tôi" trùng trong nút (+).
- Gom nút là hàm thuần `toolbarGroups.js` (test `tests/treeToolbarGroups.test.js`), không sửa `FamilyTreeEditor.jsx`.
- **Còn mở:** ảnh mẫu `docs/anh/` chưa chụp lại (thanh công cụ đổi); CSS cũ `.fte-viewMode`/`.fte-rootPicker` trong `FamilyTreeEditor.v2.css` không còn dùng,
  đã xoá 26/11 (47 quy tắc ở hai file CSS, không JSX nào dùng); ở 390px cây lúc mở vẫn bị cắt hai bên và tên xuống dòng ở chế độ Chi tiết (có từ trước, thuộc phần vẽ cây).

## Đợt 25/11/2026 – Q-1 + Q-2: trợ lý không lộ liên hệ, chỉ hỏi với tư cách chính tài khoản (nhánh gộp `q12`)

Đã làm:
- Q-2: `resolveViewerPersonId` (`Backend/src/modules/chatbot/viewerPerson.js`) thay chỗ đọc `currentMemberId` ở `/ask`, `/history`, xóa lịch sử,
  `/suggestions`, `/relationship/:id`, 👍/👎. Chỉ nhận hồ sơ chính hoặc liên kết `self` của tài khoản trong đúng dòng họ, bỏ liên kết `self`
  đã cấp cho tài khoản khác.
- Q-1: SĐT/email/địa chỉ của người khác không vào JSON trả về, metadata lưu, prompt LLM. Tin cũ: `chatbotHistoryMetadata.filterHistoryRows`
  che cả giá trị liên hệ trong chữ (message, metadata) ở `/history` và ở ngữ cảnh hội thoại gửi LLM. Tìm tên khi đồ thị lỗi trả rỗng cho thành viên.
- `/history` cho thành viên chưa gắn hồ sơ đọc tin `current_member_id IS NULL` của chính tài khoản.
- Test: `chatbot.viewerPerson`, `chatbot.historyContact`, `chatbot.historyText`, `chatbot.graphFailure`, `chatbot.contactLeak` (chạy toàn bộ
  CASES và CONVERSATION của bộ đo).

Còn mở:
- `/api/chatbot/path`: manager/admin tra quan hệ A–B tùy ý trong dòng họ (đã chốt 25/11). Từ Q-8, thành viên thường bị ép đi từ hồ sơ của chính mình (cùng bộ phân giải với `/ask`).
- ~~Frontend hiện tên "góc nhìn" khác người trợ lý dùng~~: đã soát 26/11, Frontend lấy cả id và tên từ `/api/me/context` và `POST /context/person` (máy chủ luôn trả cả hai khi thành công), không tự ghép. Route `POST /api/me/context/person` nay có schema `setCurrentPerson`. Còn mở: id sai gửi lên `/ask` vẫn bị bỏ qua lặng lẽ. **S**
- ~~Chưa có test `/ask` với id người khác~~: đã thêm 26/11 `tests/chatbot.askViewer.test.js` (thành viên gửi `currentMemberId` của người khác, tin lưu mang hồ sơ của chính họ).
- Che liên hệ trong chữ dựa trên khớp đúng giá trị đang lưu: giá trị đã sửa sau khi tin được lưu thì không khớp nữa. **S**

## Soát schema DB 15/11/2026 (DB TiDB đang cấu hình trong `Backend/.env`)

DB được dựng từ `init.sql` cũ nên thiếu phần gói cước và quỹ. Đã thêm và áp `database/migrations/2026_11_15_billing_fund_missing_schema.sql`
(bảng `plans`, `subscriptions`, `payments`, `fund_campaigns`, `password_reset_tokens`; 9 cột `event_costs`, 5 cột `event_contributions`). Còn mở:

- Đã tạo 4 gói qua API quản trị (FREE 200 hồ sơ, BASIC 49k/tháng, STANDARD 99k/tháng, PREMIUM 199k/tháng). Giá và giới hạn là số đề xuất,
  sửa ở trang quản trị gói. Repo vẫn chưa có dữ liệu mẫu cho `plans`: DB mới phải tạo lại gói `FREE`, nếu không thêm người báo 500.
- `GROQ_MODEL=llama-3.3-70b-versatile` trong `.env` (và trên Render nếu đặt giống) đã bị Groq gỡ: mỗi lần khởi động tốn một lần gọi 404 rồi mới
  chuyển model dự phòng. Nên xóa biến này hoặc đặt `openai/gpt-oss-120b` (qwen chỉ được 1000 token ra/phút ở gói miễn phí). **S**
- Nhãn "Đời N" trên cây nay mặc định ẩn (bật ở tuỳ chỉnh giao diện cây, lưu theo `tree_style.showGenerations`): ảnh mẫu `docs/anh/` còn nhãn đời,
  cần chụp lại bằng `Frontend/dev/tree-shots.sh`. Hai thanh menu admin/manager đổi sang nền đỏ son: chưa soát ở 390x844. **S**
- Trang admin "Quản lý gia phả": nút xóa dòng họ đang dùng nhầm chuỗi "Không thể xóa dòng họ" làm nhãn (title). **S**
- `plans`, `subscriptions`, `payments`, `fund_campaigns` không có `CREATE TABLE` ở đâu ngoài file migration trên, và `npm run migrate` không chạy file `.sql`:
  DB mới phải áp tay file này (gộp vào việc sinh lại `init.sql`, E7.9).
- Bảng có trong schema cũ nhưng mã không còn dùng, không tạo lại: `payment_events`, `system_settings`, `photo_restorations`.

## Đã xong, gỡ khỏi các danh sách cũ

| Mục trong docs cũ | Bằng chứng trong mã |
|---|---|
| Đưa bộ đo chatbot vào CI có ngưỡng | `.github/workflows/ci.yml`: `chatbot-e2e-check.js --min 82 --min-conversation 7` |
| Hỏi "con trưởng / con thứ N / con út" | `intentParserService.js:203`, `chatbotController.js:698` |
| Giỗ theo người (`death_anniversary_lunar`) | `calendar.controller.js:534-630`, `chatbotController.js:1048` |
| "Tải thêm" cho bảng tin bài viết | `GeneralPosts.jsx` + `getGeneralPosts({ beforeId })` |

---

## Xong trong đợt 22/10/2026 (commit `3c4c6c8`..`ffba8f8`)

- 2.1 i18n: ~330 chuỗi trong 21 file + test so khớp key vi/en (`Frontend/tests/localeParity.test.js`). Tiêu đề cột bảng sự kiện ở `TaskManagementPage.jsx` đã dùng `t()` (kiểm lại ở đợt 6).
- 2.2 "Xem trên cây" từ chat (`?focus=&highlight=`), 2.3 "Tải thêm" thông báo/kỷ niệm/sự kiện quản lý, 2.4 log câu chưa hiểu + `scripts/chatbot-unknown-report.js`, 2.5 👍/👎.
- Chat: giao diện mới, màn chào, mobile toàn màn hình, báo máy chủ khởi động, xóa lịch sử (ẩn mềm), chuẩn hóa cách gõ (không dấu, viết tắt) an toàn với tên người. E2E 107/107.
- Test backend không thể chạm DB thật (`tests/setup.env.js`).

**Deploy backend lần này cần:** sao lưu DB, rồi `npm run migrate` (bảng `chatbot_feedback`, cột `chatbot_messages.hidden_at`). Chưa migrate thì chat vẫn chạy, chỉ 👍/👎 và xóa lịch sử báo lỗi.

Đợt 2 cùng ngày (`d7cec89`..`a3e019a`):
- Chatbot hiểu 30 câu phương ngữ/teencode/lỗi l-n/câu kể dài (e2e 137/137, test tên người `tests/chatbot.dialectTeencode.test.js`).
- 2.6/2.7: `ConfirmDialog` + `useConfirm()` thay toàn bộ 17 `window.confirm`; modal có form hỏi "bỏ thay đổi?" khi Esc/bấm nền (`useDismissable`).
- `LoadingState`/`EmptyState`/`ErrorState` dùng chung, lỗi thân thiện (`friendlyError.js`), banner "máy chủ đang khởi động" toàn app (`services/pendingRequests.js`).

Đợt 3 (23/10) — commit `c8ac2dc`..`0b6e191` đã lên main:
- Lỗi hành động hiện thông báo thân thiện (giữ message nghiệp vụ 4xx), `Loading/Error` state dùng chung cho trang admin.
- Chatbot hiểu thứ bậc sinh ("anh hai", "chú út", "bác cả", "cô ba", "thím năm", "dượng ba"), e2e 166/166.
- Sự kiện được giao của member: phân trang keyset + "Tải thêm".
- Gợi ý chủ động giỗ/sinh nhật trong 14 ngày tới (đi qua luồng bản nháp nhắc lịch).
- Thay đổi này: chip gợi ý hiển thị `hint` ("còn 5 ngày") và biểu tượng lịch cho `create_event_draft`; `.gitignore` bỏ qua `.claude/worktrees/`.

Còn mở từ đợt này:
- ~~Rà 4 ca e2e tự đặt; lọc thứ bậc "chú út/bác cả/thím ba"/"anh hai/chú út"; "ong co" không dấu~~ Xong (e2e 166/166): thứ bậc giữ qua chuẩn hóa (`kinshipBirthOrder.js`), "hai/ba/năm…" mơ hồ Nam/Bắc thì hỏi lại khi hai cách hiểu cho hai người khác nhau.
- ~~Lỗi hành động hiện `err.message` thô; trang admin chưa có state chung~~ Xong (đợt 3). Còn: `ErrorState` ở trang admin chưa có nút "Thử lại".
- ~~Danh sách sự kiện của member chưa phân trang~~ Xong (đợt 3, keyset + "Tải thêm").
- "ba co toi" không dấu nay hiểu là cụ (mơ hồ với "bà cô"); "chu ba/thim ba" không dấu chưa nhận thứ bậc.
- Chưa ai mở giao diện mới trên trình duyệt thật (390px/1280px).

Đợt 4 (23/10) — commit `fb6587f`..`03e5681` (chưa push):
- Hết phiên đăng nhập thì chuyển về `/login?redirect=...`, đăng nhập xong quay lại trang cũ.
- Validate đầu vào (`Backend/src/shared/validation/`) cho route ghi: auth, tree, fund, post, invitation, đổi role, task, kỷ niệm, hồ sơ, thông tin/đăng ký dòng họ, tài khoản admin, lưu trữ. Lỗi trả 400 dạng `{success:false,message,errors:[{field,message}]}`.
- Cây gia phả thu gọn/mở rộng nhánh: mặc định 3 đời quanh người đang xem, nhớ theo từng người dùng + dòng họ, có "mở hết/đặt lại" và badge +N.
- Trang "Sổ gia phả" in/lưu PDF (`/user|/manager/genealogy-book`): gom theo đời, lọc nhanh, chỉ người còn sống; có link từ trang cây.
- Xuất cây bằng SVG vector: PNG 1–4x rasterize từ SVG, nhúng font, thẻ tham chiếu; giữ các tùy chọn cũ (chế độ, nền, tiêu đề, khung, giao diện).
- Chatbot: giỗ/sinh nhật gắn `person_id`, lặp hằng năm (tự điền ngày từ hồ sơ); sửa/xóa lịch qua chat có thẻ xác nhận, chỉ lịch của chính mình. Từ thứ bậc sinh không dấu ("chu ba", "thim nam"...).
- CSS mobile: panel thông báo, modal/bảng quỹ-thành viên-bài viết, cỡ input/nút chạm, xuống dòng chữ dài. Admin có nút "Thử lại" ở `ErrorState`.

**Deploy backend đợt này cần:** sao lưu DB, rồi `npm run migrate` (bảng `chatbot_feedback`; cột `chatbot_messages.hidden_at`, `calendar_events.person_id`, `calendar_events.repeat_yearly`).

Còn mở từ đợt 4:
- Chưa QA trên trình duyệt thật: agent Chrome không gõ mật khẩu production, người dùng phải tự đăng nhập.
- Ảnh đại diện khi xuất cây vẫn là chữ cái đầu, chưa nhúng ảnh thật.
- Validate chưa phủ route calendar/events.
- "ba co toi" vẫn mơ hồ (cụ vs bà cô).

Đợt 21 (15/11) — AI tiếng Việt: L4 (`text/pattern.js`) và L6 (parser quan hệ đọc chữ có dấu, sau cờ).

- **L4** `chatbot/text/pattern.js`: mẫu câu viết một lần bằng chữ có dấu (`'^{kin} của {self} {ask:who}'`), khớp ba mức, trả `groups` cắt từ câu gốc. Nhóm từ ở `text/lexicon/groups.js` (dạng không dấu tự sinh). Mức 2 chỉ bỏ qua loại thanh: "lả" khớp "là", còn "ba" không khớp "bà", "cô" không khớp "cố". Test `tests/chatbot.text.pattern.test.js` (6).
- **L6** `chatbot/text/relationshipParser.js` + `text/lexicon/kinshipEdges.js`: "bà" là bà, "ba" trong câu có dấu là cha, "cố" là cụ; câu không dấu trả mọi cách đọc (`readings`). `relationshipParsing.js` chọn parser theo cờ `CHATBOT_ACCENT_FIRST` (mặc định **tắt**) và có `pickRelationshipReading`: các cách đọc ra cùng người thì trả lời, khác người thì hỏi lại. Nối vào `chatbotController.js` (ba chỗ), `queryPlannerService.js`, `kinshipReferenceService.js`. Test `tests/chatbot.text.relationshipParser.test.js` (8, chạy cho cả hai parser).
- **Số đo:** Backend 299 → 313 test. Bộ có dấu thêm nhóm "Chuỗi quan hệ" 13 câu (96 → 109 câu).

  | | Bộ chính | Hội thoại | Bộ có dấu | Nhóm "Chuỗi quan hệ" |
  |---|---|---|---|---|
  | Cờ tắt (đang chạy thật) | 199/199 | 7/7 | 99/109 | 3/13 |
  | Cờ bật | 199/199 | 7/7 | 109/109 | 13/13 |

- **Lỗi đang có trên bản chạy thật (cờ tắt), lộ ra từ nhóm mới:** parser cũ bỏ dấu cả câu nên "Bà của Trần Văn Khôi" trả cha của Khôi, "Cố của …" trả cô, "Con của bà tôi" trả con của cha, "Chồng của bà tôi" trả vợ của cha; câu không dấu "ba cua …", "co cua …" tự chọn cha/cô thay vì hỏi lại. Bật cờ thì cả 10 câu đúng.
- **Danh sách khác biệt** (`node scripts/chatbot-parser-diff.js`): 11/315 câu đổi câu trả lời. 10 câu là nhóm "Chuỗi quan hệ" (sai → đúng). Câu còn lại chỉ đổi chữ: "con của cô ruột tôi thì là gì của tôi" → "chưa tìm thấy con của cô của bạn" (mất chữ "ruột" trong nhãn, vẫn đúng người). **Chờ người dùng xem danh sách này rồi mới bật cờ mặc định (L14).**
- CI thêm một bước chạy hai bộ đo với cờ bật, `continue-on-error` (chỉ in số, chưa chặn).
- `chatbotController.js` 2.693 → 2.690 dòng. Dài thêm: `kinshipTermService.js` +2, `queryPlannerService.js` +1, `kinshipReferenceService.js` +6, `text/nameMatch.js` +17 (`restoreAccents`).
- **Khác kế hoạch L6:** không sửa `relationshipExpressionResolver.js` (việc chọn cách đọc nằm ở `relationshipParsing.js` vì phải gọi `resolveKinshipChain`); cờ áp cho cả `queryPlannerService` và `kinshipReferenceService`, không chỉ hai chỗ trong controller, vì câu "Con của bà tôi" đi qua hai file đó; script so sánh so câu trả lời cuối của bộ đo thay vì so kết quả parser. `text/pattern.js` đổi câu sang dạng tương ứng rồi khớp (mỗi ký tự thành đúng một ký tự) thay cho sinh lớp ký tự.
- **Còn mở:**
  - Câu hỏi lại ở luồng tìm người vẫn in cụm không dấu ("Có 2 người khớp với "ba toi"") vì parser ý định cũ cắt tên trên câu đã bỏ dấu; `restoreAccents` chỉ là cầu tạm, bỏ khi xong L8.
  - "vo cua ba toi la ai" (không dấu) hỏi lại giữa cha và hai bà, dù chỉ cha có vợ trong dữ liệu: luồng tìm người chọn người trước rồi mới tìm vợ.
  - `coreferenceResolver.js` còn gọi parser cũ (L13). "ma", "vợ chồng" có trong parser cũ, không có trong bảng từ không dấu.
  - Từ không ghi cạnh ở `kinshipEdges.js` (dượng, ông chú, bà cô, ông trẻ…) chỉ trả lời được khi gia phả có nhãn tương ứng.
  - L7–L8, L10, phần còn lại của L11, L12–L17.
- **Database:** tên máy chủ Aiven trong `.env` không còn phân giải DNS (kiểm 15/11 trên ba máy chủ DNS). Aiven bỏ gói MySQL miễn phí: không tạo mới từ 6/11/2026, **21/12/2026** tắt và xóa dữ liệu lẫn bản sao lưu. Việc của người dùng: vào console.aiven.io xem dịch vụ còn không, bật lại và `mysqldump` ngay (`docs/SAO_LUU.md`), rồi chọn nơi mới (mục E/H của kế hoạch chưa tính việc này).

Đợt 20 (15/11) — soát phân quyền Backend, chỉ lập kế hoạch (mục Q của `KE_HOACH_TONG_THE.md`), không đổi mã:
- Chưa thấy lỗ hổng ở: xác thực route, cô lập dòng họ của trợ lý, quyền sửa cây của member, ẩn thông tin liên hệ, phòng socket.
- Đã xác nhận cần sửa: trợ lý nhận `currentMemberId` từ client (hỏi "với tư cách" người khác trong cùng họ); route bí danh trong `server.js` không có schema kiểm tra đầu vào; vai trò so bằng số rải rác; test quyền ít và test cô lập không chạy trong CI.
- Cần kiểm thêm (chưa biết có lỗi không): dữ liệu gửi LLM và payload của trợ lý có mang SĐT/email/địa chỉ không; khóa sửa giới hạn có nối được tới người ngoài phạm vi không; `process-due` của voice; toàn bộ Frontend.
- Chờ người dùng duyệt các bước Q-1..Q-9 và ba câu ở Q3.

Đợt 19 (14–15/11) — viết lại lõi vẽ cây (N10: R1–R8) và phần đầu AI hiểu tiếng Việt có dấu (L1, L2, L3, L5, L9, một phần L11). Chưa commit.

**Cây (Frontend):**
- Lõi vẽ nằm ở `features/tree/model/` (hàm thuần, chạy được bằng `node --test`): `config.js`, `geometry.js`, `personOrder.js`, `unions.js`, `layout/` (`blocks`, `generationRows`, `autoLayout`), `scene/` (`cardMetrics`, `nodes`, `anchors`, `displayTree`, `routes`, `lines`, `bounds`); hook `hooks/useTreeScene.js`.
- Xóa `treeLines.js` (623 dòng, không ai dùng), `treeLayout.js`, `treeDisplayNodes.js`, `treeConstants.js`, các nhánh `USE_LOCAL_DRAFT_LAYOUT`, state `displayNodePositions`, phần đọc/ghi bản nháp bố cục ở localStorage. `treeUnions.js` chuyển thành `model/unions.js`.
- Tự sắp xếp chạy 1 lần cho mỗi bản dữ liệu (trước 2 lần); mô hình vợ chồng dựng 2 lần (trước 3). Người không có quyền sửa bố cục không còn dựng tay nắm chỉnh đường (`controls: false`).
- Kết quả vẽ **không đổi**: test `treeScene.snapshot.test.js` so mã băm vị trí, thẻ, điểm nối, chuỗi đường nối của 7 cây mẫu (tới 2.000 người, màn hình ngang/dọc, đường đã chỉnh tay, xuất ảnh) với ảnh chuẩn chụp từ mã cũ; bộ ảnh `tree-shots.sh` mã mới so mã cũ lệch 0,000% ở cả 15 ảnh. Thêm `treeScene.invariants.test.js` (23 test: không chồng thẻ, mỗi người một thẻ chính, thứ tự anh chị em, giữ vị trí kéo tay).
- Số dòng: lõi vẽ 1.575 dòng đang dùng + 623 dòng chết → 1.395 dòng; `FamilyTreeEditor.jsx` 3.774 → 3.653. Frontend 153 test, ESLint 0 lỗi / 110 cảnh báo (như trước), build OK.
- **Khác kế hoạch N10:** không dùng cờ `?scene=new` (thay bằng so mã băm với mã cũ trước khi xóa); nhánh đường "trục ngang" và "trục dọc" chưa gộp làm một vì gộp sẽ đổi hình, chỉ tách thành hai hàm ngắn dùng chung bộ ghi đường; `scene/lines.js` 204 dòng; `buildUnionModel` trong `model/unions.js` vẫn là một hàm khoảng 120 dòng (chuyển nguyên văn).
- **Còn mở:** R9 (đường nối bám theo thẻ khi kéo); ba câu ở N10 chưa có trả lời nên giữ nguyên kéo chỉnh đường nối, đổi cỡ thẻ, lưu vị trí theo người; chưa thử tay trên trình duyệt (kéo thẻ, kéo đường nối, xuất ảnh, thu gọn nhánh), mới có test và ảnh chụp tự động; ảnh mẫu `docs/anh/cay-A3/mau` lệch 0,08–0,99% so với ảnh chụp trên máy này từ trước khi sửa (do môi trường chụp), nên chụp lại bộ mẫu.

**AI tiếng Việt (Backend):**
- Bộ đo mới `node scripts/chatbot-e2e-check.js --suite accent` (96 câu, dòng họ mẫu `scripts/chatbot-e2e/datasetAccent.js`): số mốc trước khi sửa **62/90**, sau khi sửa **96/96** (thêm 6 câu quyền hạn). Bộ cũ giữ 199/199, hội thoại 7/7. CI có ngưỡng từng nhóm. Dòng họ Lê chuyển ra `scripts/chatbot-e2e/datasetLe.js` (file script 700 → 682 dòng).
- Mới: `chatbot/text/vietnameseText.js` (toNFC gộp dấu rời và kiểu hoà/thuỷ, ba mức so khớp, tách từ), `text/lexicon/` (xưng hô viết một lần có dấu; bảng không dấu và bảng mơ hồ tự sinh: `ba` = cha/bà, `co` = cố/cô), `text/repair.js` (sửa sai thanh và sót dấu trong câu có dấu, không đụng tên người), `text/nameMatch.js` (Hòa thắng Hoa/Hóa khi gõ có dấu; câu không dấu thì hỏi lại), `intents/personFields.js`. `kinshipTermService.js` đọc từ lexicon (228 → 110 dòng). Test `tests/chatbot.text.test.js` (+8), Backend 299 test.
- Sửa lỗi lộ ra từ bộ đo: "Cô tôi tên gì?" bị hiểu là tìm người tên "Toi Gi"; "Ba mẹ tôi là ai?" trả cha của mẹ; "Trần Văn Nam sinh năm nào?" cắt mất chữ Nam vì coi là "năm sinh"; "Hưng là ai?" (tên một chữ) báo ngoài phạm vi; "co toi la ai" trả lời thẳng là cô dù họ có cả cố.
- Quyền hạn: không sửa khâu lấy dữ liệu và lọc quyền; nhóm "Quyền hạn" trong bộ đo kiểm thành viên thường hỏi bằng câu có dấu, sai thanh, không dấu, tên một chữ đều không nhận SĐT/email/địa chỉ.
- **Khác kế hoạch L:** chưa viết `text/pattern.js` (L4) và chưa viết lại parser quan hệ (L6) hay tách 27 parser (L7–L8), nên `intentParserService.js`, `relationshipQueryParser.js`, `memberSearchService.js` vẫn bỏ dấu ở nhiều chỗ; phần sửa lần này là lớp chuẩn hóa chạy **trước** các parser cũ. Mức 2 (bỏ thanh) coi "bà" và "ba" giống nhau, khác câu ghi ở L2; lớp sửa dấu chỉ sửa khi có đúng một từ khớp nên không lẫn hai từ này. Không dùng cờ `CHATBOT_ACCENT_FIRST` vì chưa thay parser nào.
- **Rủi ro cần theo dõi:** lớp sửa dấu có thể đổi nhầm một từ thường ngoài danh sách giữ nguyên (`text/lexicon/words.js`, `KEEP_WORDS`) thành từ gia phả, ví dụ đã gặp "cái nôi" → "nội" (đã thêm vào danh sách). Thêm từ vào danh sách khi gặp trong câu thật (`chatbot-unknown-report.js`).
- Ba file cũ dài thêm vài dòng (trái quy ước "không làm file cũ dài thêm"): `memberSearchService.js` +7, `typingNormalizer.js` +2, `chatbotController.js` +2. `intentParserService.js` 782 → 778.
- **Còn mở:** L4, L6–L8, L10 (lưu trạng thái hỏi lại vào DB, chip hỏi lại), phần còn lại của L11 (Telex, l/n, s/x), L12–L17.

Đợt 18 (14/11) — chỉ lập kế hoạch, không đổi mã:
- `KE_HOACH_TONG_THE.md` thêm mục J (lộ trình tiếp theo, hai luồng UI và AI), K (giao diện cổ điển pha hiện đại, K1–K10), L (AI hiểu tiếng Việt chi tiết, L1–L17), M (cách giao việc cho Opus/Sonnet).
- Thêm mục N (vẽ và hiện cây, N1–N9), O (tương tác trên cây, O1–O5), P (bầu người phụ trách công việc, P1–P7; sáu câu cần quyết ở P8).
- Thêm N10 (viết lại lõi vẽ cây, R1–R9) sau khi đọc mã: `treeLines.js` 623 dòng là mã chết; sắp xếp chạy 2 lần và `buildUnionModel` 3 lần mỗi lần dữ liệu đổi; `buildDisplayTree` 300 dòng, `buildDisplayTreeLines` 350 dòng. Ba câu cần quyết trước R6: giữ kéo chỉnh đường nối, giữ đổi cỡ thẻ, lưu vị trí theo người hay theo thẻ.
- Người dùng đã bảo làm ngay phần vẽ cây và phần AI tiếng Việt (xem Đợt 19). **Còn chờ duyệt:** K (giao diện) và P (bầu người phụ trách), cùng các câu hỏi ở mục I, N10, P8. Ba câu hỏi mới ở mục I (phông chữ điều khiển, LLM khôi phục dấu, nhớ vùng miền theo tài khoản).

Đợt 17 (12/11) — Giai đoạn 3 (A3, H1.1, H1.4, H1.5, H4.2, H4.4, E7.3):
- **A3.1** nhãn "Đời N" tách khỏi dải đời thành lớp riêng, dính mép trái vùng nhìn (`--fte-view-left` do `useTreeViewport` ghi thẳng lên DOM), nằm dưới thẻ để không che tên.
- **A3.2** cụm nút zoom thêm "Tìm tôi" và "Về thủy tổ"; tìm người/nhảy tới làm thẻ nháy sáng (`utils/tree-editor/treeFlash.js`, class `is-flash` trong `TreeCardExtras.css`). Phóng/di chuyển cây chạy ngay khi bật giảm chuyển động (`motionMs`).
- **A3.3** điện thoại: nút zoom, nút thanh thao tác thẻ và các nút trong bảng ≥ 44px (`pointer: coarse`); bảng chi tiết vợ chồng thành bảng trượt từ dưới lên ở ≤ 680px; `100vh` → `100dvh` ở CSS cây, layout, auth, manager, time-capsule; popup kết quả tìm không tràn. Sửa lỗi Đợt 16: "vừa khít" lúc mở cây trên điện thoại bị `centerOnInit` ghi đè → tắt `centerOnInit`, kiểm lại sau 520 ms và đặt thẳng nếu chưa tới đích.
- **A3.4/H4.4** khung chờ chung báo "Máy chủ đang khởi động…" sau 5 giây (`shared/hooks/useSlowLoading.js`); trang cây quản lý hiện khung chờ thay vì vùng trắng; `RouteErrorBoundary` bọc nội dung từng trang trong 4 layout, lỗi render chỉ thay phần nội dung và tự reset khi đổi đường dẫn.
- **H1.1/H1.4/H1.5** `index.html` bỏ font không dùng hoặc tải trùng (Old Standard TT; Cinzel Decorative, Lora đã có `@import` trong CSS), Merriweather bỏ 900, Material Symbols chỉ tải wght 300–700; thêm meta description, Open Graph, Twitter card. Ô nhập trên điện thoại ≥ 16px (iOS không tự phóng to).
- **H4.2/A3.5** `Frontend/dev/tree-shots-compare.mjs` so ảnh tự động (mã thoát 1 khi lệch); ảnh mẫu mới ở `docs/anh/cay-A3/mau`, chụp 2 lần lệch 0%. Kịch bản thử tay U06–U14 trong `KICH_BAN_TEST_FULL.md`.
- **E7.3** (2 commit chỉ di chuyển): `features/genealogy` → `features/tree`; 21 hàm API chỉ cây dùng chuyển từ `api/managerService.js` sang `features/tree/api.js` (managerService export `managerRequest`/`managerRequestWithConfirmation` để giữ nguyên xử lý lỗi; `getManagerTree`, `updateManagerClanInfo` re-export vì trang khác cũng dùng). Thư mục cây không còn import `managerService.js`. Vẫn còn import chéo có từ trước: admin, ai-chat, duplicates import từ `features/tree`.
- Hàm kiểm tra form người chuyển sang `utils/tree-editor/personFormRules.js` (+3 test) để `FamilyTreeEditor.jsx` không dài thêm: 3.807 → 3.775 dòng.
- Kiểm tra: Frontend 122 test, ESLint 0 lỗi / 110 cảnh báo, build OK; gốc repo test + lint OK. Không đổi backend.
- **Còn mở:**
  - Bảng trượt từ dưới lên mới thử bằng CSS ở 390px giả lập; chưa thử điện thoại thật, chưa có thao tác vuốt xuống để đóng.
  - Ảnh "390" của `tree-shots.sh` bị cắt vì Chrome headless trên Windows không thu cửa sổ dưới ~500px (xem `docs/anh/cay-A3/README.md`).
  - `Frontend/public/sodogiapha.png` (4 MB) không được dùng ở đâu; xóa nếu nhóm đồng ý.
  - Thu gọn mặc định "3 đời quanh tôi" ẩn Đời 1 với dữ liệu xem thử; xem lại quy tắc khi người xem ở đời thấp.
  - E7.2 (tách `FamilyTreeEditor.jsx`) vẫn mở.

Đợt 16 (12/11) — Giai đoạn 2 phần còn lại (A2.4–A2.8), làm lại từ đầu vì nhánh dở của Đợt 14 không có trên máy này:
- **A2.4** thẻ một người, thẻ vợ chồng, thẻ tham chiếu bọc `React.memo`; vị trí/cỡ truyền dạng số; hàm xử lý ổn định qua `hooks/useStableCallback.js`; tô sáng gom một object memo. Lớp vẽ tách ra `components/TreeCanvasLayers.jsx` (`TreeLinesLayer` memo, `TreeNodesLayer`).
- **A2.5** chỉ vẽ thẻ/đường nối giao với cửa sổ vẽ = vùng nhìn + 1 màn hình mỗi phía (`utils/tree-editor/treeViewport.js`, `hooks/useTreeViewport.js`). Cửa sổ chỉ đổi khi vùng nhìn chạm mép nên kéo nền thường 0 commit. Thẻ đang kéo/chọn luôn được giữ.
  - **Nguyên nhân lỗi màn hình trống ở Đợt 14:** react-zoom-pan-pinch 4 không có `onTransformed` (tên đúng là `onTransform(ref, state)`), nên callback cũ chưa bao giờ chạy. Giờ `onTransform` gọi `syncView` ở mọi lần biến đổi, kể cả khi đang chạy hoạt ảnh.
- **A2.6** mức zoom nằm trong ref; `--fte-inv-scale`/`--fte2-zoom-comp` ghi thẳng lên canvas; nhãn % đọc qua `useSyncExternalStore`. State chỉ đổi khi qua ngưỡng: dưới 35% `is-zoomFar` (chỉ tên), 35–70% `is-zoomMid` (tên + năm), từ 70% đầy đủ. Bỏ việc ghi mức zoom trước `setTransform` (trước đây trên điện thoại "vừa khít" lúc mở bị thư viện bỏ qua, nhưng chế độ thu nhỏ xa vẫn bật ở 68%).
- **A2.7** cụm nút zoom bỏ `backdrop-filter`; thẻ `contain: layout style` (không dùng `paint` vì thanh thao tác và huy hiệu tràn ngoài mép thẻ); thu nhỏ xa bỏ bóng thẻ. **A2.8** chuyển động rê/chọn 150 ms qua `--tc-motion`/`--tl-motion`, tắt khi `prefers-reduced-motion`.
- **Số đo** (cùng cách đo Đợt 14), 2.000 người, trước → sau: DOM 26.484 → ~1.800 phần tử; chọn một người commit 207 → 20 ms; zoom 157 → 9 ms/commit; kéo thẻ 104 → 20 ms/commit, khung p95 33 → 17 ms. 500 người: chọn người 35 → 17 ms, kéo thẻ 50 → 60 fps.
- Kiểm tra: Frontend 116 test (+6 `tests/treeViewport.test.js`), ESLint 0 lỗi / 110 cảnh báo (như trước), build OK. Bộ ảnh `dev/tree-shots.sh` 1280×800 giống `docs/anh/cay-A1/sau`. Đã thử trên trình duyệt (pane): kéo nền xa nhiều lần không lộ khoảng trống, zoom, rê chuột hiện thanh thao tác, bấm mở hồ sơ, nút vừa khít ở 390px.
- **Còn mở:**
  - Ảnh 390px khác ảnh mẫu vì hai việc có từ trước: (1) trạng thái thu gọn mặc định "3 đời quanh tôi" ẩn Đời 1 của dữ liệu xem thử (`hiddenAncestors [1,2]`); (2) lần "vừa khít" tự động lúc mở cây trên điện thoại bị thư viện bỏ qua (cây ở 68%, lệch sang phải). Nên xem ở A3.3.
  - Thu gọn/mở nhánh vẫn "nhảy" (chưa có hoạt ảnh vị trí: hoạt ảnh transform sẽ đánh nhau với kéo thẻ). Lúc mới mở cây lớn vẫn vẽ hết một lần trước khi biết vùng nhìn.
  - `FamilyTreeEditor.jsx` còn 3.807 dòng, trước 3.896 (E7.2: tách file, commit riêng chỉ di chuyển). Chưa thử trên điện thoại thật, chưa thử kéo nhiều thẻ / đổi cỡ thẻ bằng tay.
- Backend: `.env` trỏ `mysql-…aivencloud.com` nhưng tên máy này không còn phân giải DNS (dịch vụ Aiven có thể đã tắt/xóa), nên backend chạy local không vào được DB. Cần kiểm tra trên trang Aiven.

Đợt 15 (12/11) — phần còn lại của trang chủ do admin quản lý (việc của đợt 11, không thuộc giai đoạn nào trong `KE_HOACH_TONG_THE.md`) (backend `89acfe8`, frontend đợt này):
- **Đã xong:** khối demo ở `/tinh-nang`, trang `/loi-ich` (benefits, benefits_why), sidebar `/tin-tuc` (tin mới, danh mục, đăng ký), trang chi tiết bài `/tin-tuc/:id` (`NewsArticlePage.jsx`, `fetchPublicNewsItem`), video và FAQ ở `/huong-dan` (nhúng chỉ qua `buildVideoEmbed`, không dùng link admin nhập làm `src`), chân trang (`SiteFooter.jsx` + `.css`: thương hiệu, liên hệ, cột link, mạng xã hội). Mọi khối ẩn được; chưa có dữ liệu DB thì giao diện như cũ.
- Trang admin `/dashboard/landing`: 5 tab theo nhóm trang, đủ 18 mục, ô "Nội dung chi tiết" cho bài tin, chọn biểu tượng liên hệ/mạng xã hội, kiểm link/ảnh/video trước khi lưu. Tách thành `landingAdminConfig.js`, `LandingFields.jsx`, `LandingEditors.jsx` (file gốc 439 → 300 dòng).
- **Sửa lỗi i18n:** khối `admin.landing` nằm nhầm ở `eventsTasks.admin.landing` trong vi/en nên trang admin trang chủ hiện khóa thô; đã chuyển về đúng chỗ (không đổi chuỗi nào), thêm 60 key mới.
- `buildDefaultSection("demo")` lấy đủ 3 điểm nổi bật (trước chỉ 2, "Lấy nội dung hiện tại" sẽ làm mất điểm thứ 3).
- Test: `tests/landingContent12.test.js` (+16). Sau khi gộp lên `origin/main` (Giai đoạn 0–2 của Fable): Frontend 110 test, ESLint 0 lỗi / 110 cảnh báo, `vite build` OK; đã mở lại trên trình duyệt với router 7. Đổi chỉ ở Frontend nên không chạy lại test Backend.
- **Deploy cần:** sao lưu DB rồi `npm run migrate` (file `database/migrations/2026_10_30_site_content_more.sql`: cột `content_vi`/`content_en`).
- **Cần QA trình duyệt (chưa chạy):** 4 trang công khai và chân trang khi chưa seed (phải giống cũ); seed rồi sửa từng mục mới; video YouTube/Vimeo/.mp4 và link sai bị chặn; bài tin có nội dung mở `/tin-tuc/:id`, id sai hiện "Không tìm thấy"; 390px; nút demo giờ là `<button>` gọi `navigate`/`window.open` (giữ CSS cũ).
- Còn mở: khối "custom" chưa làm; phân trang ở `/tin-tuc` vẫn là nút giả; ô đăng ký nhận tin chưa gửi đi đâu; `App.css` có hai khối `.site-footer` chồng nhau.

Đợt 14 (10/11) — Giai đoạn 2 (A2: tương tác mượt), phần đầu (phần còn lại xong ở Đợt 16; nhánh `wip/a2-memo-culling` không còn cần):
- **Đã xong, đã push** (`0de1aa4`): A2.1 công cụ đo `Frontend/dev/tree-perf.mjs` + trang xem thử nhận `?n=500|2000`, `?expand=1`, `?profile=1`; A2.2 `hooks/useNodeDrag.js` thay 4 handler kéo (trong lúc kéo chỉ đổi transform, thả mới ghi state; đường nối mờ đi vì chưa đi theo); A2.3 thẻ đặt vị trí bằng `transform: translate()`.
- **Số đo** (Vite dev, React bản dev, Chrome headless không GPU; chỉ để so trước/sau), kéo một thẻ 60 bước: 500 người 62 commit × 65 ms, 23 fps → 5 commit, 49 fps. 2.000 người trước khi sửa: 63 commit × 227 ms, 3,8 fps; DOM 26.484 phần tử.
- **Đang dở, CHƯA xong, nằm ở nhánh local `wip/a2-memo-culling`** (commit `4ea0091`, chưa push, không gộp vào main khi chưa sửa lỗi): A2.4 thẻ bọc `React.memo` với props nguyên thủy (`TreeCanvasNodes.jsx`, `TreeCanvasLines.jsx`, `useStableHandlers.js`) và A2.5 chỉ vẽ phần cây đang nhìn (`utils/tree-editor/treeViewport.js`, state `viewRect`, hàm `syncView`/`moveView` trong `FamilyTreeEditor.jsx`).
  - **Lỗi phải sửa trước**: cây từ 150 thẻ trở lên, kéo nền đi xa thì màn hình trống thẻ. Đo 2.000 người sau 3 lần kéo nền 900px: 0 React commit, 0 thẻ trong vùng nhìn, tức `viewRect` không được cập nhật khi kéo nền. Nghi `onTransformed` của react-zoom-pan-pinch 4.0.3 không gọi khi kéo nền (chưa xác nhận). Hướng thử: thêm `onPanning`/`onPanningStop` gọi `syncView`, rồi chạy lại `node dev/tree-perf.mjs 2000` và xem dòng "sau các thao tác" có `cardsInView` > 0.
  - Số đo của nhánh dở (chưa tin được cho tới khi sửa lỗi trên): 500 người kéo thẻ 4 commit, 59 fps, DOM 6.633 → 1.738 phần tử; 2.000 người kéo thẻ 59 fps, DOM 26.484 → 1.842.
  - Chưa làm ở nhánh dở: test cho `treeViewport.js`; kiểm tra lại bộ ảnh `dev/tree-shots.sh` (đặc biệt chọn người, tô đường quan hệ, thẻ tham chiếu); thử kéo thẻ vợ chồng, kéo nhiều thẻ, đổi cỡ thẻ; lúc mới mở cây lớn vẫn vẽ hết một lần trước khi biết vùng nhìn.
- **Chưa bắt đầu**: A2.6 mức chi tiết theo zoom (state chỉ đổi khi vượt ngưỡng; hiện mỗi nấc lăn chuột vẫn render lại editor), A2.7 bỏ `backdrop-filter` trong vùng cây, A2.8 chuyển động 120–180 ms, tách tiếp `FamilyTreeEditor.jsx` (còn 3.905 dòng trên main; đích E7.2 là dưới 300).
- **Chưa thử tay**: mọi thứ của A1 và A2 mới kiểm bằng Chrome headless; cần kéo thả, rê chuột, điện thoại thật.

Đợt 13 (10/11) — Giai đoạn 1 (A1: thẻ trên cây), xem `docs/anh/cay-A1/README.md`:
- **Đã xong**: A1.1 bộ ảnh trước/sau (15 ảnh mỗi bên, script `Frontend/dev/tree-shots.sh`); A1.2 biến `--tc-*`, `--tl-*` và màu trạng thái trong `tokens.css`; A1.3 kiểu thẻ gom về `styles/TreeCard.css` + `TreeCardExtras.css` (571 dòng), gỡ 238 rule thẻ/đường nối khỏi hai file cũ (5.750 → 4.049 dòng), `.fte-cardName` còn một khai báo gốc; A1.4 thứ bậc thông tin; A1.5 `TreeCardToolbar.jsx`, thẻ thường còn 5 phần tử DOM; A1.6 `styles/TreeLines.css`.
- **Sửa kèm**: nhãn % zoom và chế độ "thu nhỏ xa" bị cũ sau khi nhảy tới một người hoặc tô đường quan hệ (`focusPerson`, `fitToPersonIds` không cập nhật `currentScale`).
- **Khác kế hoạch**: mã chỉ có 2 chế độ hiển thị và 3 chủ đề; không dùng `vector-effect: non-scaling-stroke` cho đường nối vì Chrome vẽ mờ/mất nét dọc khi zoom nhỏ, thay bằng biến `--fte-inv-scale`.
- **Chưa kiểm tra**: mới chụp bằng Chrome headless. Cần thử tay: rê chuột hiện thanh thao tác, kéo thẻ, đổi cỡ thẻ, điện thoại thật (chạm để chọn rồi mới thấy nút), thẻ tham chiếu, vợ lẽ/ly hôn (viền nét đứt), tộc trưởng/thủy tổ (huy hiệu góc), người đang sửa/lỗi dữ liệu.
- **Còn mở**: thẻ vợ chồng chưa có huy hiệu thủy tổ (thẻ không biết ai là thủy tổ); vạch màu của nửa phải nằm sát nút thắt; trên điện thoại cây tràn mép phải khi "vừa khít" (để A3.3).

Đợt 12 (10/11) — Giai đoạn 0 của `KE_HOACH_TONG_THE.md` (sửa gấp và dọn dẹp), commit `73bb25a`..:
- **Đã xong trong mã**: ẩn SĐT/email/địa chỉ với thành viên thường (H2.3, `genealogy/contactPrivacy.js`); CORS theo `FRONTEND_URL` + `CORS_ORIGINS` (H3.3); không trả `error.message` thô (H3.2); bỏ `console.log` (H4.6); `npm audit` về 0 ở cả hai phía: `xlsx` → `exceljs`, `react-router-dom` 6 → 7 (H3.4); dọn gốc dự án, `CLAUDE.md`, ảnh nền WebP 6,2 MB → 175 KB (E7.1); MySQL local trong `docker/docker-compose.yml` (H2.5); workflow sao lưu `.github/workflows/backup.yml` + `docs/SAO_LUU.md` (H2.1). G0 (model Groq) và H3.1 (token trên URL ảnh) đã xong từ đợt 6.
- **Kiểm tra đã chạy**: Backend 291 test, e2e chatbot 199/199, Frontend 89 test, ESLint 0 lỗi/114 cảnh báo, build. Chưa mở trình duyệt.
- **Phải làm tay trước khi coi Giai đoạn 0 là xong**:
  1. Sao lưu: đặt 6 secret `BACKUP_*` trên GitHub, chạy tay workflow một lần, thử khôi phục theo `docs/SAO_LUU.md`. Workflow chưa chạy lần nào.
  2. MySQL local: bật Docker Desktop rồi `docker compose -f docker/docker-compose.yml up -d` + `npm run migrate`. File compose mới chỉ kiểm cú pháp, chưa chạy thật (Docker trên máy đang tắt).
  3. Render: nếu frontend chạy ở tên miền khác hai tên miền mặc định trong `config/cors.js` thì đặt `CORS_ORIGINS`. Xem `GROQ_MODEL` có còn trỏ model đã ngừng không (G-1) và xem hạn mức thật trong trang quản trị Groq để điền bảng G2/E2.
  4. Trình duyệt: đi nhanh đăng nhập → cây → quay lại/đổi trang (router 7), ảnh nền mới ở trang chủ/đăng nhập/layout, logo ở thanh bên, xuất và nhập Excel quỹ (chỉ còn nhận `.xlsx`), thành viên thường mở hồ sơ người khác trên cây không còn thấy SĐT/email/địa chỉ; thành viên nhập khóa sửa tạm thì các ô liên hệ của người được sửa hiện lại và lưu không bị xóa trắng.
  5. `database/schema/defaultdb.sql` (đã gỡ ở `14710e5`) chứa email và mã băm mật khẩu tài khoản thật và vẫn nằm trong lịch sử git từ commit đầu. Nếu repo công khai: đổi mật khẩu các tài khoản đó; muốn xóa hẳn khỏi lịch sử thì phải viết lại lịch sử (git filter-repo) và force-push.
- **Còn mở của E7.1**: gộp hai `vercel.json` (cần biết Root Directory của project trên Vercel); `public/sodogiapha.png` 4 MB không thấy mã nào dùng, giữ lại vì nội dung trang chủ trong DB có thể trỏ tới; `init.sql` chỉ có 18 bảng, phần còn lại do `npm run migrate` tạo (sinh lại `init.sql` đầy đủ thuộc E7.9).

Đợt 11 (30/10) — trang chủ do admin quản lý, commit `90586db` (backend), `3d8aaa9` (frontend):
- **Đã xong:** admin thêm/sửa/xóa/sắp xếp/ẩn-hiện nội dung trang chủ không cần sửa mã. Mô hình 2 bảng `landing_sections` (mỗi mục 1 dòng: hero, about, features, stats, news, guide; chữ vi/en, ảnh, thứ tự, hiển thị) và `landing_items` (mục con: tiêu đề/nội dung/giá trị-ngày/nhãn liên kết vi-en, ảnh, link, icon). Chọn 2 bảng thay vì JSON mỗi mục để sửa/xóa/sắp xếp từng mục con bằng một câu SQL, không phải đọc-sửa-ghi cả khối.
- API: `GET /api/public/landing?lang=` (không đăng nhập, cache 60s, `content: null` khi chưa có dữ liệu/chưa migrate nên trang giữ nguyên i18n) và `/api/admin/landing/*` (chỉ admin; sửa mục, CRUD + sắp xếp mục con, khôi phục mặc định, seed). Chi tiết trong `docs/API_LIST.md`. Chỉ lưu văn bản thuần (bỏ thẻ HTML), link/ảnh chỉ `http(s)` hoặc `/...`; validate bằng bộ `validate` sẵn có của repo (không dùng zod).
- Frontend: `useLandingContent()` + hàm ghép `features/public/landing/landingContent.js`; Hero, Giới thiệu, Tính năng, Số liệu và trang Tính năng/Tin tức/Hướng dẫn dùng chung dữ liệu; trang admin `/dashboard/landing` ("Trang chủ" trong menu admin). Test: backend +10 (226 tổng), frontend +10 (78 tổng); ESLint 138 cảnh báo (không tăng).
- **Deploy cần:** sao lưu DB, rồi `npm run migrate` (hoặc chạy `database/migrations/2026_10_30_site_content.sql`) tạo `landing_sections`, `landing_items`. Chưa migrate thì trang chủ vẫn chạy như cũ; trang admin báo "chưa tạo bảng". Sau khi deploy: vào `/dashboard/landing` bấm "Lấy nội dung hiện tại" để sao chép chữ vi/en đang dùng vào DB rồi mới sửa.
- **Cần QA trình duyệt (chưa chạy được vì không chạy server/DB thật):** (1) chưa seed: trang chủ giống hệt cũ; (2) seed rồi sửa tiêu đề hero/ảnh nền/nút, kiểm tra xuống dòng và ảnh nền; (3) ẩn từng khối rồi đổi thứ tự khối trên trang chủ; (4) thêm/sửa/xóa/đổi thứ tự thẻ Tính năng, Số liệu, Tin tức, Hướng dẫn rồi xem /tinh-nang, /tin-tuc, /huong-dan; (5) tải ảnh lên (≤ 5MB) và dán URL; nhập `javascript:` vào link phải bị chặn; (6) đổi ngôn ngữ vi/en; (7) "Khôi phục mặc định" có hộp xác nhận; (8) điện thoại 390px; (9) thành viên/quản lý vào `/dashboard/landing` bị chặn (403).
- **Việc còn mở:** khối "demo" của Tính năng (tiêu đề + 2 nút + cây mẫu), khối Lợi ích (`/loi-ich`), sidebar Tin tức (tin mới, danh mục, đăng ký), video và FAQ của Hướng dẫn, chân trang vẫn là i18n cứng; `News` chưa có trang chi tiết từng bài (nút "Đọc thêm" trỏ `link_url` nếu admin nhập). Mục "custom" (khối tự thêm) chưa làm. Bản tiếng Anh để trống thì mục con dùng chữ tiếng Việt, còn chữ cấp mục dùng i18n mặc định. Cache công khai là bộ nhớ từng tiến trình (nhiều instance sẽ chậm tối đa 60s mới đồng bộ). Ảnh upload lưu trong `media_files` (LONGBLOB) nên ảnh lớn làm DB phình; cân nhắc CDN.

Đợt 10 (30/10) — tối ưu UI (không đổi giao diện), commit `016e263`, `cd146de`, `0e8660c`, `95befcf`:
- **Bundle vào trang** (`016e263`): bản dịch tải theo ngôn ngữ đang dùng (`i18n.js` + `i18nReady` trong `main.jsx`), `AdminLayout`/`ManagerLayout`/`MemberLayout` lazy (kéo theo socket.io-client), biểu đồ `ManagerDashboard` tách chunk. `index.js` 120,6 → 23,6 KB gzip; JS ban đầu ~196 → ~134 KB (kể cả bản dịch vi); `index.css` 30,9 → 22,2 KB.
- **Design tokens** (`cd146de`): `Frontend/src/styles/tokens.css` (67 biến: 30 màu, bo góc, cỡ chữ, z-index, bóng, khoảng cách), thay 1.945 giá trị CSS trùng khớp tuyệt đối bằng `var(--…)` trong 39 file; đã so CSS build trước/sau (chỉ khác cách minifier viết lại). Chưa gộp màu gần giống, chưa có dark mode.
- **A11y** (`95befcf`): `aria-label` cho 59 nút chỉ có icon và 29 ô nhập thiếu nhãn, alt i18n cho ảnh, `role="button"` + Enter/Space cho 9 thẻ/dòng bấm được (`shared/utils/a11yClick.js`), `styles/a11y.css` giảm chuyển động theo `prefers-reduced-motion`; 17 key `a11y.*`. ESLint 139 → 138.
- **Đề xuất cần QA trình duyệt**: `docs/UI_TOI_UU_DE_XUAT.md` (915 màu hex khác nhau, 122 kiểu nút, `.btn-primary` định nghĩa 2 lần trong `App.css`, ~140 chỗ nghi lỗi mobile, ảnh nền `backgroundbanner.png` 6,2 MB / `sodogiapha.png` 4,1 MB nên đổi WebP).
- **Deploy cần**: không có migration.
- **Cần QA trình duyệt**: lần tải đầu chờ bản dịch, đổi ngôn ngữ (import động), fallback khi tải layout theo vai trò, dashboard quản lý hiện `LoadingState` trước biểu đồ; Tab/Enter/Space trên thẻ thư mục dòng họ và dòng quỹ (nút bên trong vẫn bấm riêng được); viền focus mới trên các thẻ đó.
- Còn mở: các mục trong `UI_TOI_UU_DE_XUAT.md`; `html-to-image` không dùng (gỡ được); Login/Register vừa import tĩnh vừa lazy nên lazy không có tác dụng; `DashboardHome` còn import recharts trực tiếp; logo trùng trong `public/`.

Đợt 9 (30/10) — nút soạn thông báo từ lịch, xuất GEDCOM, AI tóm tắt quỹ:
- **Nút "Soạn thông báo cho sự kiện này"** (trang lịch `/user|/manager/calendar`): sự kiện chưa qua, không phải lịch hệ thống/sinh nhật → chuyển tới `/user|/manager/posts?compose=1&event=<id>`; form đăng bài mở sẵn panel AI với sự kiện đã chọn (dùng lại `POST /api/ai/post-draft/generate`). Trang lịch của admin (`/dashboard/calendar`) chưa có nút vì không dùng form đăng bài này. Chỉ frontend, test `postAiHelpers.test.js`.
- **2.3 "Tải thêm"** ✅: kiểm lại thì đã làm từ đợt 22/10 (thông báo, kỷ niệm, sự kiện member/manager đều có `before_id` + `has_more`/`next_before_id` + nút FE + test) → chỉ cập nhật tài liệu, không đổi code.
- **4.5 Xuất GEDCOM (một phần)**: `GET /api/manager/tree/export.gedcom` (admin/manager; admin thêm `clan_id`) → file `.ged` GEDCOM 5.5.1 UTF-8, CRLF: INDI (NAME `Tên /Họ/`, SEX, BIRT/DEAT theo `*_date_precision`, PLAC = quê quán, NOTE = tiểu sử), FAM (HUSB/WIFE/CHIL, MARR), có cả quan hệ `visibility=managers`; không có SĐT/email/địa chỉ; tên file qua `buildContentDisposition`. `gedcom.service.js` (hàm thuần) + `gedcom.controller.js`; nút "Xuất GEDCOM" ở trang cây quản lý. Test `genealogy.gedcom.test.js`.
- **AI tóm tắt quỹ**: `POST /api/ai/fund-summary/generate` (admin/manager/member như xem thống kê quỹ, `aiRateLimit`, zod `generateFundSummary`, 503 `AI_UNAVAILABLE`). Server tự tính số liệu khoản đã duyệt theo kỳ tháng/quý/năm hoặc khoảng ngày (`fundSummary.service.js`), prompt chỉ có số liệu (không tên người), trả `summary` + `numbers` + `unverified[]` (số trong lời tóm tắt không có trong số liệu); kỳ không có giao dịch thì không gọi AI. FE: `FundAISummary.jsx` trong `FundAnalytics`. Test `ai.fundSummary.test.js` (DB và Groq giả).
- **Deploy cần**: không có migration mới. Backend chỉ thêm endpoint; cần `GROQ_API_KEY` thì AI tóm tắt mới chạy (không có thì 503, UI báo thân thiện).
- **Cần QA trình duyệt** (chưa ai mở): nút soạn thông báo trên lịch → form đăng bài (390px/1280px, id `death-…`/`manager-event-…`); nút "Xuất GEDCOM" tải file và mở thử bằng phần mềm gia phả (Gramps/Ancestry); khung "AI tóm tắt" ở trang quỹ của quản lý (mobile, kỳ tùy chọn, key Groq thật).
- Còn mở: **nhập GEDCOM** đã có API xem trước; còn bước duyệt và ghi người, hộ, quan hệ; GEDCOM chưa xuất DIV (ly hôn), OBJE (ảnh), nơi sinh riêng (PLAC đang là quê quán); AI tóm tắt chưa có nút ở trang quỹ của member và chưa so sánh với kỳ trước; ngưỡng "giao dịch lớn" (≥ 10% tổng kỳ, tối thiểu 1 triệu) là giả định cần nhóm xác nhận.

Đợt 8 (30/10) — AI soạn bài đăng, tô sáng đường quan hệ, người trùng lặp:
- **AI soạn bài/thông báo**: `POST /api/ai/post-draft/generate` (`postDraft.service.js`, zod `generatePostDraft`, quyền admin/manager/member như đăng bài, `aiRateLimit`, 503 `AI_UNAVAILABLE`). Nhận `idea` và/hoặc `event_id` (id lịch số, `birthday-/death-<người>-<năm>`, `manager-event-<id>-<ngày>`); server tự đọc sự kiện trong dòng họ, 404 nếu không được xem; trả `unverified[]` (ngày/giờ AI tự thêm). FE: `PostAIAssist.jsx` trong form tạo bài (chọn sự kiện sắp 30 ngày, loại, giọng). Test `ai.postDraft.test.js`, `postAiHelpers.test.js`. Không cần migration.
- **2.2 ✅ Tô sáng đường quan hệ**: nút "Xem đường quan hệ trên cây" gửi `path` (id người theo thứ tự) qua `?path=`/sự kiện; `treePathHighlight.js` (hàm thuần) tính node + cạnh; cây tô cam, làm mờ phần còn lại, hiện tạm người trong nhánh đang thu gọn (`revealIds` trong `useTreeViewMode`, không lưu), thu phóng vừa, nút "Bỏ tô sáng". Test `treePathHighlight.test.js`.
- **Người trùng lặp**: `GET /api/manager/tree/duplicates` (admin/manager, `limit`/`offset`), `POST /api/manager/tree/duplicates/dismiss`. `duplicates.service.js` chấm điểm (tên bỏ dấu, lệch 1 ký tự, năm sinh theo precision, giới tính, cha mẹ, đời), gom xô theo tên gọi, loại cặp cha-con/vợ-chồng. Trang `/manager/duplicates` so sánh cạnh nhau, "Mở hồ sơ" (tới cây), "Không trùng" (có xác nhận). Test `genealogy.duplicates.test.js`.
- **Deploy cần**: sao lưu DB rồi `npm run migrate` (bảng `genealogy_duplicate_dismissals`, file `database/migrations/2026_10_30_genealogy_duplicate_dismissals.sql`). Chưa migrate thì danh sách vẫn chạy, chỉ "Không trùng" tự tạo bảng khi lưu lần đầu (nếu DDL runtime bị tắt thì báo lỗi).
- **Cần QA trình duyệt** (chưa ai mở): form đăng bài + AI trên 390px; "Xem đường quan hệ trên cây" với đường đi qua nhánh thu gọn (desktop/mobile, cả `.fte2`); trang `/manager/duplicates`.
- Còn mở: KHÔNG có gộp tự động (rủi ro cao: phải dời cha mẹ/con/vợ chồng/tài khoản/media); hoàn tác "Không trùng" chưa có UI; gợi ý trùng chưa xét tên vợ/chồng/quê quán; "Soạn thông báo cho sự kiện" mới ở form đăng bài (chưa có nút trên trang lịch); đường quan hệ bị lọc quyền riêng tư có thể thiếu cạnh (vẫn tô node).

Đợt 7 (30/10) — AI gợi ý tiểu sử:
- **Đã gỡ (10/11, khi merge origin/main):** trùng chức năng với `POST /api/ai/person/:id/biography-draft` + `BiographyDraftDialog` (đợt 6 nhánh local). Đã xóa endpoint, `personBiography.service.js`, schema, `BiographyAIButton.jsx`, i18n `tree.inspector.bioAi`, CSS `.fte-bioAi*` và test. Các dòng dưới chỉ là lịch sử.
- `POST /api/ai/person-biography/generate` (`ai.controller.js`, `personBiography.service.js`, zod `generatePersonBiography`): server tự đọc dữ kiện theo `person_id` (ngày theo `*_date_precision`, quê quán, cha mẹ, vợ/chồng, con; bỏ qua quan hệ `visibility=managers` với người không phải admin/manager), kiểm quyền như sửa hồ sơ (`assertTreeMutationPermission` + `assertCanManagePersonId`), prompt không có SĐT/địa chỉ, ghi chú người dùng coi là dữ liệu không đáng tin. Chỉ trả bản nháp.
- Frontend: `BiographyAIButton.jsx` trong `PersonInspector` điền ô tiểu sử, hỏi xác nhận khi ô đã có chữ; i18n vi/en.
- Test: `tests/ai.personBiography.test.js` (8 test, DB và Groq giả). Không cần migration.
- Còn mở: QA trên trình duyệt (desktop + điện thoại), chưa dùng family_memories vì bảng không gắn với người cụ thể; hỏi nhóm có cho đưa nơi sinh/địa chỉ vào bản nháp không.

Đợt 6 (30/10, Sonnet) — rà lại B3, 2.4, 2.5 theo kế hoạch 1 giờ; **không cần code mới**:
- B3: tiêu đề cột bảng sự kiện ở `TaskManagementPage.jsx` đã dùng `t()` từ trước.
- 2.4 (log câu chưa hiểu + `scripts/chatbot-unknown-report.js`) và 2.5 (👍/👎: bảng `chatbot_feedback`, `POST /api/chatbot/messages/:id/feedback`, nút trong chat, i18n vi/en, test `chatbot.feedback.test.js`) đã có từ đợt 22/10; bảng P2 giờ đánh dấu ✅.
- Baseline kiểm tra: Backend 167 test pass; Frontend 53 test pass, ESLint 0 lỗi / 139 cảnh báo (không đổi), `vite build` OK.
- Migration cần khi deploy: không có thêm; vẫn là các file của đợt 5 và 22/10 (`password_changed_at`, `chatbot_feedback`, `chatbot_messages.hidden_at`).
- Còn mở: như danh sách "Còn mở từ đợt này" của đợt 5 (QA trình duyệt, `<style>` ở `ClanFundPage`/`FundAnalytics`, cảnh báo ESLint cần người xác nhận).

Đợt 5 (29/10, Sonnet theo kế hoạch 1 giờ) — 6 commit `c8b8ef5`..`fcab1ab`, chưa push:
- Dependency: `npm audit fix` + nodemailer 10 (API `createTransport/sendMail` đã thử). Backend chỉ còn `xlsx` (không có bản vá; chỉ dùng để ghi file nên giữ lại). Frontend còn 2 lỗi moderate của `react-router` (cần nhảy lên v7, breaking) — để sau.
- Đổi/đặt lại mật khẩu thu hồi token cũ: cột `accounts.password_changed_at`, `verifyToken`/socket/media từ chối token có `iat` sớm hơn mốc; `PUT /api/member/password` trả token mới (frontend tự lưu). Thiếu cột thì chạy như cũ. `isTokenRevoked` dùng chung.
- Xuất Excel quỹ chống formula injection (`shared/utils/spreadsheet.js`); header `Content-Disposition` của media an toàn với tên file tiếng Việt (`shared/utils/contentDisposition.js`).
- Validate route calendar (tạo/sửa/xóa lịch).
- FE: `<Trans>` thay `dangerouslySetInnerHTML` cho chuỗi i18n; viền focus bàn phím chung (`index.css`); dọn import không dùng (cảnh báo ESLint 148 -> 139).
- Phát hiện thêm: `installSessionGuard` được import ở `App.jsx` nhưng **chưa từng được gọi**, và `Login.jsx` không đọc `?redirect=` — hai nửa của "hết phiên thì về /login?redirect=" ở đợt 4 chưa chạy. Đã nối cả hai; đổi 401 "sai mật khẩu hiện tại" thành 400 để guard không đăng xuất nhầm.

**Deploy backend đợt này cần:** sao lưu DB, rồi `npm run migrate` (cột `accounts.password_changed_at`; hoặc chạy `database/migrations/2026_10_29_accounts_password_changed_at.sql`). Chưa migrate thì đăng nhập/đổi mật khẩu vẫn chạy, chỉ chưa thu hồi token cũ.

Còn mở từ đợt này:
- Khối `<style dangerouslySetInnerHTML>` ở `ClanFundPage.jsx` (~1190 dòng) và `FundAnalytics.jsx` **không chuyển ra `.css`**: chúng đang ghi đè `FundDesign.css` nhờ nằm trong DOM, chuyển file sẽ đổi thứ tự cascade — cần QA bằng mắt trên trình duyệt thật.
- Chưa QA bằng trình duyệt: guard phiên (hết hạn token, đổi mật khẩu rồi dùng tab khác), redirect sau đăng nhập, viền focus.
- Cảnh báo ESLint còn 139: `set-state-in-effect` 51, `exhaustive-deps` 42, `no-unused-vars` 24 (hàm/state chết ở `ManagerLayout.jsx`, `TaskManagementPage.jsx`, `TimeCapsulePage.jsx`… cần người xác nhận là code chết hay dang dở).
- Việc lớn còn lại từ kế hoạch 1 giờ (file kế hoạch đã xóa vì xong): JWT trong `localStorage` thay vì cookie httpOnly (**L**: CORS credentials, CSRF, socket); chuyển CSP từ Report-Only sang chặn sau khi xem báo vi phạm trên bản deploy; ảnh đại diện thật khi xuất cây. Token trong URL đã xong ở đợt 6.

Đợt 6 (30/10, Sonnet; file kế hoạch đợt 6 đã xóa vì xong) — 21 commit `49a5b40`..`90afb83`, chưa push:
- **Test tích hợp trên DB test:** `cd Backend && npm run test:integration` (49 test, tự tạo/dọn dữ liệu `ITEST_`/`itest_`; không chạy trong CI). Phủ đăng nhập/đổi/đặt lại mật khẩu, khóa tài khoản, **cô lập dòng họ A/B** (20 test kèm đối chứng, **không tìm thấy lỗ hổng**), token media, socket, rate limit, header bảo mật, tiểu sử AI, phân trang row-value và thanh toán `FOR UPDATE`/`DATE_ADD` (xong P0.4 và P3.5). Dọn tay: `node scripts/itest-cleanup.js`.
- **Bảo mật:** đăng nhập Google/Facebook dùng mã một lần thay JWT trên URL; ảnh/ghi âm dùng token media riêng (scope `media`, `GET /api/auth/media-token`); đổi/đặt lại/đặt hộ mật khẩu, khóa, lưu trữ, đổi vai trò đều ngắt socket (đường admin và manager đặt mật khẩu hộ trước đây **không thu hồi token**, đã sửa); rate limit đổi mật khẩu/upload/xác thực lời mời; HSTS + CSP cho API; CSP **Report-Only** cho frontend (cả hai `vercel.json`).
- **AI:**
  - **Groq đã gỡ model `llama-3.3-70b-versatile` (404)** nên mọi lời gọi LLM trước giờ lặng lẽ rơi về luật; `groqClient.js` giờ tự chuyển sang `qwen/qwen3.8-27b` / `gpt-oss`.
  - Lớp chặn bịa tên/năm/ngày cho câu LLM viết; bộ đo có LLM thật `scripts/chatbot-llm-eval.js` (production-like **25/26**, số liệu ở `TIEP_TUC_AI_TRA_LOI.md`).
  - Sửa 3 lỗi luật: "ap toi co…", "ba co toi" (hỏi lại bà cố/bà cô kèm tên), "thế hệ của tôi là đời nào". E2E 187 → 199.
  - **Tính năng mới "AI soạn tiểu sử / lời tưởng niệm"** (`POST /api/ai/person/:id/biography-draft` + hộp thoại trong hồ sơ người và hồ sơ cá nhân): chỉ ra bản nháp, không tự ghi.
- **Giao diện:** viền focus bàn phím; dọn code chết (ESLint **139 → 114**); i18n nốt cây gia phả; nút micro có `aria-label`.
- `scripts/data-quality-report.js` (chỉ đọc) — xong phần liệt kê của P0.6; xem số liệu bên dưới.

**Deploy đợt này cần:** không có migrate mới (cột `accounts.password_changed_at` của đợt 5 đã chạy). Lưu ý khi deploy:
- **Frontend và backend phải deploy cùng nhau.** Backend mới không còn nhận JWT đăng nhập qua `?token=` của ảnh/ghi âm: bản frontend cũ còn mở sẽ thấy ảnh cần token bị 404 cho tới khi tải lại (PWA tự cập nhật). Frontend mới vẫn nhận `?token=` ở `AuthCallback` để không vỡ đăng nhập Google/Facebook trong lúc chờ.
- Mã đăng nhập mạng xã hội lưu trong bộ nhớ: chỉ đúng khi Render chạy **một instance**.
- Biến `GROQ_MODEL` trên Render nếu còn là `llama-3.3-70b-versatile` thì vô hại (tự chuyển model), nhưng nên đổi sang `qwen/qwen3.8-27b`.
- Không bật `CHATBOT_LLM_REWRITE=all` (làm đúng giảm từ 96% xuống 81%).
- Sau deploy: xem console trình duyệt trên bản Vercel để thấy báo vi phạm CSP Report-Only; hết báo thì mới đổi header sang `Content-Security-Policy`.
- **Tự thử Google/Facebook login sau deploy** (không thể test OAuth thật ở local).

Số liệu `data-quality-report.js` (942 người thật, 725 tài khoản; đã loại 5000 người "Load Test" do script đo tải sinh ra, nên cân nhắc xóa chúng): 5 tài khoản có tên hiển thị là email; 0 tài khoản active chưa gắn người; 11 người có ngày `exact` rơi vào 01/01; 62 node mồ côi (chưa kiểm xem là dữ liệu thử hay thiếu quan hệ; mẫu có người ở `clan_id` 13, 9, 12 và cả `clan_id` NULL); 0 con sinh trước cha mẹ.

Còn mở từ đợt này:
- **QA bằng trình duyệt chưa làm được** (Chrome của công cụ không với tới `localhost`): bảng 12 kịch bản ở `docs/report/QA_2026-10-30.md`. Rủi ro lớn nhất cần xem bằng mắt: `App.jsx` chờ lấy token media lúc khởi động, hộp thoại "AI soạn tiểu sử", redirect sau khi hết phiên.
- `startAudioRecording` ở `TimeCapsulePage.jsx` còn nguyên nhưng **nút ghi âm đã bị gỡ khỏi JSX ở commit `69813f0`** — khôi phục hay xóa?
- `eventStats` ở `TaskManagementPage.jsx` (bộ đếm sự kiện toàn họ, commit `5466783`) đã tính nhưng chưa hiển thị — làm nốt giao diện hay bỏ?
- Khối `<style dangerouslySetInnerHTML>` (~1190 dòng) ở `ClanFundPage.jsx` và `FundAnalytics.jsx` vẫn chưa chuyển ra `.css` (cần QA mắt).
- Câu LLM "Kể về ông X" có thể thêm chi tiết mềm ("sinh ra và lớn lên ở…") mà grounding không bắt được (chỉ bắt tên/năm/ngày). Bản nháp tiểu sử luôn cần người đọc lại.
- `social_token` (token đăng ký 15 phút) vẫn nằm trên URL `/register?social_token=`; JWT vẫn lưu trong `localStorage` (chuyển cookie httpOnly là việc lớn).
- Nhận xét múi giờ: `markPaymentAsPaid` lấy gốc `DATE_ADD` từ `new Date()` của JS còn `NOW()` theo DB; lệch 7 giờ nếu máy chạy khác múi giờ DB (trên Render cả hai UTC nên vô hại).
- Nâng `react-router-dom` lên v7 (2 lỗi moderate của frontend) chưa làm; `xlsx` không có bản vá nhưng chỉ dùng để ghi file.
- Họ `Load Test` 5000 người trong DB test nên dọn (xem `scripts/load-test-family-tree.js`).

## P0 — Chặn hoặc rủi ro trên môi trường thật (làm trước khi demo/nộp)

Không làm được từ máy local vì `Backend/.env` trỏ vào DB thật; cần người có quyền Render/TiDB Cloud. Thứ tự làm tiếp của cả dự án (S1–S7) nằm ở đầu `KE_HOACH_TONG_THE.md`.

| # | Việc | Ghi chú | Công sức |
|---|---|---|---|
| 0.1 | **Sao lưu DB (TiDB Cloud, trước đây là Aiven)** trước mọi lần deploy; secret `BACKUP_*` của `backup.yml` phải trỏ sang TiDB, chưa kiểm | Các hàm `ensure*Schema` tự `ALTER` ở request đầu | S |
| 0.2 | Đặt key Groq và `GROQ_MODEL=openai/gpt-oss-120b` trên Render (AI trả 503) | Thiếu key thì chatbot chỉ trả theo luật; model cũ trong `.env` đã bị gỡ | S |
| 0.3 | Chạy `npm run migrate` một lần, xem bước nào báo `✖`, rồi bật `DISABLE_RUNTIME_DDL=true` | Sau khi có bản sao lưu | S |
| 0.4 ✅ | Thử trên MySQL thật: giao dịch mua gói (`FOR UPDATE`, `DATE_ADD`), phân trang row-value `(created_at, id) < (...)`, tài khoản bị khóa chuyển về `/account-disabled` | Test hiện chỉ chạy trên DB giả | S |
| 0.5 | Đo p95 thật của `/api/chatbot/ask` trên Render | Free plan có cold start 30–60 giây; ghi số vào `TIEP_TUC_AI_TRA_LOI.md` | S |
| 0.6 | (Kiểm lại: DB TiDB ngày 15/11 chỉ có 1 dòng họ, 119 người, 2 tài khoản, có thể không còn dữ liệu cần dọn.) Dọn dữ liệu mẫu: tên hiển thị là email, tài khoản chưa liên kết với người trên cây, hồ sơ chỉ biết năm nhưng `*_date_precision = 'exact'` | Viết script chỉ đọc để liệt kê trước, sửa sau | M |

## P1 — Chờ nhóm quyết định (không code trước khi có câu trả lời)

1. Thêm trường "trưởng họ / trưởng chi" hay giữ câu trả lời "chưa ghi nhận"?
2. Trợ lý có được trả số điện thoại, địa chỉ không, theo quyền nào? Hiện mặc định không trả.
3. Có cấp key Groq riêng cho dev để chạy bộ kiểm tra có LLM không?
4. Bước chọn "bạn là ai" trong chat có gắn vĩnh viễn tài khoản với hồ sơ không? Hiện chỉ ghi vào `account_people`.

## P2 — Giá trị cao, rủi ro thấp (nên làm ngay)

| # | Việc | Hiện trạng đã kiểm | Ai làm | Công sức |
|---|---|---|---|---|
| 2.1 | **i18n**: đưa chuỗi tiếng Việt viết cứng vào `vi.json`/`en.json` | 36 file `.jsx` còn chuỗi có dấu; nhiều nhất là `ArchivedMembersDialog` (~23), `TimeCapsulePage` (~15), `GeneralPosts` (~8). Nhiều chỗ dạng `t(key) \|\| "fallback"` thì chỉ cần thêm key | Frontend | M |
| 2.2 ✅ | **Tô sáng đường quan hệ trên cây** khi AI trả lời câu quan hệ | `relationshipPath` mới chỉ vẽ trong chat (`FamilyPathVisualizer.jsx`, `RelationshipCard.jsx`); cây đã có `focusedPersonId` để nối vào | Frontend | M |
| 2.3 ✅ | "Tải thêm" cho thông báo, sự kiện, kỷ niệm | Đã có từ đợt 22/10 (kiểm lại ở đợt 9, không cần code mới): `GET /api/member/notifications`, `/api/member/memories`, `/api/member/events`, `/api/manager/events` đều nhận `limit`/`before_id` (keyset `(created_at, id) < (...)`) và trả thêm `has_more`/`next_before_id`; FE có nút "Tải thêm" ở `NotificationBell`, `TimeCapsulePage`, `TaskManagementPage`; test `pagination.lists.test.js`, `pagination.test.js`. Chỉ `getDashboard` còn `LIMIT 50` cố định (trang chủ chỉ hiện 5 mục nên không cần). Ghi chú cũ: `member.controller.js:798` lấy thông báo `LIMIT 50`, `:745` lấy sự kiện `LIMIT 50`, kỷ niệm có trần; dùng lại mẫu `beforeId` của bảng tin | Fullstack | M |
| 2.4 ✅ | Ghi log câu chatbot không hiểu (`intent = 'unknown'` hoặc phải nhờ LLM) + script lấy top 20 câu mỗi tuần | Xong ở đợt 22/10: `scripts/chatbot-unknown-report.js` (đọc `chatbot_messages`, gom nhóm), có test | Backend | S |
| 2.5 ✅ | Nút 👍/👎 cho câu trả lời của chatbot (lưu vào `chatbot_messages`) | Xong ở đợt 22/10: bảng `chatbot_feedback` + `POST /api/chatbot/messages/:id/feedback` + nút trong chat | Fullstack | S |
| 2.6 ✅ | Rà UI mobile 390px: tràn ngang, modal không đóng bằng Esc/click ra ngoài, nút bị che | Lấy danh sách từ lần chạy `KICH_BAN_TEST_FULL.md` | Design | M |
| 2.7 ✅ | Thay 17 chỗ `window.confirm` bằng dialog chung của app | Giữ lại có chủ đích vì handler phải chuyển sang async; nên làm cùng 2.6 | Design | M |

## P3 — Chất lượng mã (làm khi đã có test bảo vệ)

| # | Việc | Hiện trạng | Công sức |
|---|---|---|---|
| 3.1 ✅ | Validate đầu vào bằng zod cho các route ghi (auth, tree, fund, payment, calendar) | Chưa dùng thư viện nào | M |
| 3.2 | Tách `FamilyTreeEditor.jsx` | **4142 dòng**; trước khi tách cần test giao diện cho thêm, sửa, xóa người và lưu bố cục | L |
| 3.3 | Tách `ClanFundPage.jsx` (2756 dòng) và `modules/member/member.controller.js` (2374 dòng) | Tách theo nhóm route hoặc tab, không đổi API | M–L |
| 3.4 | Giảm cảnh báo ESLint ở frontend | Lần đo trước có 145 cảnh báo | S–M |
| 3.5 ✅ | Test tích hợp với MySQL thật (Docker) cho thanh toán và phân trang | Có thư mục `docker/`; xử lý luôn được 0.4 | M |

## P4 — Tính năng mới

| # | Việc | Ghi chú | Công sức |
|---|---|---|---|
| 4.1 ✅ | Sự kiện gắn với người, lặp hằng năm (giỗ, sinh nhật) | Lịch đã tự tính từ hồ sơ; còn thiếu bước gắn sự kiện do người dùng tạo với `person_id` | M |
| 4.2 ✅ | Sửa/xóa sự kiện qua chat, gợi ý chủ động ("sắp tới giỗ cụ X") | Luôn có bước xác nhận; chỉ trên sự kiện do chính người dùng tạo | M |
| 4.3 ✅ | Thu gọn/mở rộng nhánh, nhớ theo từng người dùng | Mặc định mở 3 đời quanh người đang xem | M |
| 4.4 một phần | Xuất báo cáo PDF gia phả | Đã có trang in "Sổ gia phả" (in/lưu PDF bằng trình duyệt); chưa tạo file PDF thật | M |
| 4.5 (xuất và xem trước nhập) | Nhập/xuất GEDCOM | Xuất xong ở đợt 9: `GET /api/manager/tree/export.gedcom` (`gedcom.service.js`, nút "Xuất GEDCOM" ở trang cây của quản lý). API xem trước nhập UTF-8 đã có. Còn giao diện, phiên duyệt và bước ghi trong giao dịch (chọn gộp/bỏ/tạo, ánh xạ ID, kiểm đồ thị, chống gửi lặp). | L |
| 4.6 | Hoàn tác thay đổi cây | Cần bảng lịch sử trước/sau | L |
| 4.7 | Đối soát quỹ qua SePay, web push | | L |

## P5 — Quy mô lớn (chỉ làm khi đo thấy chậm)

Đo trước bằng `scripts/load-test-family-tree.js`.

| # | Việc | Khi nào |
|---|---|---|
| 5.1 | Chuyển media từ MySQL LONGBLOB sang object storage, bỏ `?token=` trong URL (`shared/utils/media.js`, `api/voiceService.js`) | Khi DB phình to hoặc chậm; cần chọn dịch vụ và có key |
| 5.2 | Tải cây theo nhánh/độ sâu | Dòng họ có hơn ~5.000 người |
| 5.3 | Ghép cạnh anh chị em theo kiểu lazy cho gia đình trên 300 con | TODO ở `relationshipEngine.js:355` |
| 5.4 | Bảng dựng sẵn `person_ancestors` | Mở cây hoặc hỏi quan hệ mất hơn 1 giây |
| 5.5 | Dùng chung `graph version` và cache tài khoản giữa các instance (Redis/bảng) | Khi chạy nhiều instance; hiện đổi role/khóa tài khoản trễ tối đa 30 giây (`AUTH_ACCOUNT_CACHE_TTL_MS`) |

---

## Thứ tự đề xuất

1. P0.1 → P0.2 → P0.4 (người có quyền Render/TiDB Cloud làm, khoảng 1 giờ).
2. Chạy `KICH_BAN_TEST_FULL.md` để có danh sách lỗi UI thật, đưa vào 2.6.
3. Làm song song 2.1 + 2.3 (frontend), 2.4 + 2.5 + 3.1 (backend), 2.6 + 2.7 (design), 2.2 (cây).
4. Sau đó P3, P4 theo thời gian còn lại. P5 chỉ làm khi có số đo.

Kiểm tra trước mỗi lần push: `cd Backend && npm test`, `cd Frontend && npm test && npx eslint src && npx vite build`.

## L10 xong phần mã (nhánh `d0112-l10-hoi-lai`) – việc còn mở

- Migration `2026_12_01_chatbot_clarification_memory.sql` (bảng `chatbot_pending_clarifications`, `chatbot_preferences`) mới chạy bằng DB giả; chưa chạy trên MySQL local. Chưa chạy migration thì trợ lý tự dùng bộ nhớ tiến trình như trước.
- Lựa chọn nhớ "trong cùng hội thoại" (không hỏi lại tên/từ đã chọn) còn nằm trong RAM; khởi động lại thì hỏi lại một lần. Cách hiểu Nam/Bắc lưu theo tài khoản nên sống qua khởi động lại.
- Frontend không đổi: `getClarificationOptions` đã đọc `clarification.options`; chưa chạy lint/test/build Frontend ở nhánh này.

## Q-8 – Q8-2 và Q8-3 (đã sửa, còn thử trình duyệt)

- Q8-2: đã sửa ở `a97273a` + `4f42b76` (gộp main `0089420`). Nút sửa/xóa bài viết, kỷ niệm theo `can_modify` từ API; thiếu cờ thì tính từ hồ sơ `/api/member/profile`; chưa biết thì ẩn. Trang kỷ niệm bỏ prop `role` thừa ở route. Chưa thử trên trình duyệt: manager/admin mở `/user/time-capsule` thấy nút với kỷ niệm của người khác cùng họ; member không thấy nút với bài của người khác.
- Q8-3: đã sửa ở `3bbeb5b`. Nút thêm quan hệ trên thẻ người chỉ hiện khi có quyền sửa toàn cây (`model/relationPermissions.js`). Chưa thử trên trình duyệt với khóa sửa giới hạn.

## Bàn giao cuối đợt 01/12 (22:40, dừng vì hạn mức)

- **main local = 96835e2** (chưa push): d0112-gop (L10, E7.4, Q-5/Q-6, Q-7/K9 CI, thiết kế K2–K7, Q-8/Q-9 docs) + L11 sửa lỗi gõ + K1–K3 bộ ui-* + cây 390 + Q-8 sửa quyền. QA PASS. Số đo: Backend 482/482; e2e 199/199 + 7/7; accent 148/159 cờ tắt, 159/159 cờ bật; check-file-size xanh; FE lint 0 lỗi/112 cảnh báo, test 201/201, build OK, check:css 1793 hex.
- **Nhánh d0112-gop3 = 137a8ff, CHƯA QA, chưa vào main.** Gồm: d0112-l10-sua (6f525be, 9ff488a, 6041977 + a88814c phân loại lỗi DB), d0112-cay-390b (0a393d5 + 77921bb, đã chứa d0112-fe-sua 75e9907, a97273a, 3bbeb5b, 5ef4b78, b71a352), d0112-q8-6 (4f42b76 can_modify). Review chéo: l10-sua sửa xong sau FAIL; fe-sua sửa xong sau FAIL; q8-6 PASS. Lead đo trên gop3: Backend 494/494; e2e chính, accent cờ tắt (--min 96), accent cờ bật (--min 159) đều thoát 0; check-file-size xanh; FE lint 0 lỗi/112, test 207/207, build OK, check:css 1793 hex.
- **Bước tiếp:** QA xác nhận gop3 → `git merge --no-ff d0112-gop3` vào main (main đã có thêm commit docs này). Rồi chạy `check-file-size.js --update` và `npm run check:css -- --update` (cả hai báo có file đã giảm dưới mốc).
- **d0112-docs** (d9eb429 + có thể 1 commit ghi việc dở): cập nhật PHAN_QUYEN.md (Q8-1/4/5 đã sửa) và VIEC_CHUA_LAM.md; gộp sau gop3, xung đột với mục này thì giữ cả hai.
- **Chặn:** migration L10 chưa chạy MySQL (thiếu tài khoản cap2_test); CI tích hợp chưa chạy (chưa push); L14 chờ người dùng duyệt; cây 390 chưa thử điện thoại thật.
- **Còn mở:** cache authMiddleware và bộ nhớ lựa chọn trong hội thoại chưa chuyển sang cache chung; ER_ thật từ mysql2 chưa thử.
- Hạn mức: Codex reset 02:56 02/12, Claude reset 02:50 02/12.

## Bàn giao đợt 02/12 (10:10)

- **main local = 13d8326** (chưa push). Đã gộp theo thứ tự: `d0112-gop3` (QA PASS) → hạ mốc file-size/CSS → `d0112-docs` → `d0212-gop` (QA PASS, review chéo QA Opus).
- **Trong `d0212-gop`:** L10 hẹp (`652dd43`, Backend 2: trả lời không dấu khớp nhiều lựa chọn thì hỏi lại với danh sách đã thu hẹp, lưu qua repository); P3.3 phần backend (`bc2d11d`, Backend Sonnet: `member.controller.js` 2.408 dòng → 9 controller + 6 helper, file cũ chỉ re-export, không đổi route); P3.4 (`d1ce956`..`f28e094`, Frontend Sonnet: ESLint 112 → 72 cảnh báo); P2.1 (`619ba75`, `b9bf692`, Frontend 2: 4 chuỗi + test cùng bộ khóa vi/en; các file trong phạm vi đã dịch sẵn); P4.5 đặc tả `docs/DAC_TA_NHAP_GEDCOM.md` (BA) và thiết kế `docs/THIET_KE_NHAP_GEDCOM.md` (UI/UX).
- **Số đo trên main 13d8326:** Backend 497/497; e2e 200/200 + hội thoại 7/7; accent 148/159 cờ tắt, 159/159 cờ bật; check-file-size xanh (28 file); FE test 208/208, lint 0 lỗi/72 cảnh báo, build OK, check:css 1793 hex.
- **Nhánh dở:** `d0212-gedcom-preview` (`53fbedc`, Backend 2): `POST /api/manager/tree/import.gedcom/preview` chỉ đọc (parser UTF-8, 5 MiB/5.000 người, ABT→approximate, BEF/AFT/BET→unknown giữ nguyên văn trong cảnh báo). Backend 501/501 theo báo cáo; **chưa review, chưa QA**. Bước sau: QA → gộp; rồi bước ghi DB (gắn bản xem trước với tài khoản/dòng họ/phiên bản, quyết định bỏ qua/gộp/tạo mới, một giao dịch, chống gửi lặp) và giao diện theo thiết kế.
- **Mặc định Lead đã chốt cho P4.5** (câu hỏi mở của BA, chờ người dùng xác nhận): MVP chỉ UTF-8; 5 MiB/5.000 người; gộp trùng chỉ điền trường trống.
- **Cần thống nhất trong tài liệu GEDCOM (QA ghi Thấp):** đặc tả nói lỗi thì hoàn tác toàn bộ, thiết kế có trạng thái "đã nhập, có mục cần kiểm tra"; thiếu tên là lỗi (đặc tả) hay cảnh báo (thiết kế); thiết kế chưa nhắc số phiên bản bản xem trước.
- **Lỗi có sẵn, chưa sửa:** `Frontend/src/features/admin/pages/MembersPage.jsx` gọi `accountName(a)` thiếu `t`; tìm kiếm khi có tài khoản không tên, không email sẽ lỗi trang. Q8 ghi chú Thấp: `TimeCapsulePage` manager tạm thấy thông báo member trước khi tải hồ sơ.
- **Chưa kiểm chứng:** các trang đổi hook ở P3.4 (MembersPage, AccountPage, ManagerGenealogy) chưa chạy thật vì cần Backend có DB; Login/Register modal QA đã chạy thử trên vite. Đổi ngôn ngữ giờ làm vài trang tải lại dữ liệu một lần.
- **Việc tiếp theo đề xuất:** sửa lỗi MembersPage (S); QA + gộp `d0212-gedcom-preview`; P4.5 bước ghi DB + giao diện; P2.1 phần còn lại (ClanFundPage, TaskManagementPage, FamilyTreeEditor, các trang dev); P3.3 tách ClanFundPage; P3.4 tiếp 46 cảnh báo set-state-in-effect của loader; P3.2 chỉ sau khi có test giao diện; P4.4 PDF thật.
- **Chặn:** L14 chờ người dùng duyệt; P1 chờ nhóm quyết định; migration L10 chưa chạy MySQL (thiếu `cap2_test`); CI tích hợp chưa chạy (chưa push); cây 390 chưa thử điện thoại thật.

## P3.4 tiếp – useAsyncData (nhánh d0812-eslint)
- Hook `Frontend/src/shared/hooks/useAsyncData.js` (+ máy trạng thái thuần `shared/utils/asyncData.js`, test `tests/asyncData.test.js`). ESLint Frontend 72 → 59 cảnh báo.
- Còn set-state-in-effect chưa chuyển: MemberProfile, MemberDashboard (tải nền silent + socket), ProfileDrawer, TimeCapsulePage, TaskManagementPage, VietnamCalendarPage, BillingPage, AIChatGateway, PublicLayout (trang có form khởi tạo từ dữ liệu tải về cần mẫu "chỉnh state lúc render"). Chưa QA trên trình duyệt.

## Bàn giao đợt 08/12

- **main local = 7aa9d1c** (chưa push). Đã gộp: `d0212b-gop2` (nhập GEDCOM xem trước + ghi DB một giao dịch + giao diện năm bước, PDF sổ gia phả bằng pdfkit, tách `fundLogic.js`, sửa MembersPage, test logic FamilyTreeEditor) → `d0812-e74` (cache tài khoản và bộ nhớ hội thoại qua `platform/cache.js`) → `d0812-l12` (phương ngữ ba miền, `lexicon/regions.js`, nhóm đo "Phương ngữ") → `d0812-eslint` (hook `shared/hooks/useAsyncData.js`, 13 cảnh báo bớt).
- **Số đo trên main:** Backend test xanh (523 trước khi gộp L12 + 4 test L12); e2e chính đạt 200/200 + 7/7; accent 166/178 cờ tắt, 178/178 cờ bật; FE lint 0 lỗi/59 cảnh báo, test 254/254, build OK; gốc `npm test`, `npm run lint` xanh.
- **Cần `npm ci` ở Backend** sau khi kéo main (phụ thuộc mới `pdfkit`). Migration mới `2026_12_02_gedcom_imports.sql` chưa chạy trên MySQL.
- **Chưa thử trên trình duyệt:** luồng nhập GEDCOM, nút Tải PDF, các trang đổi sang `useAsyncData` (đổi hành vi nhỏ: tải lại sau lưu không chờ xong; lỗi tải giữ dữ liệu cũ; GenealogyManagement tự chọn clan đầu khi clan đang chọn bị xóa). Chưa chụp ảnh cây 390x844/1280x800 sau gedcom-ui.
- **Bỏ:** ba worktree `.claude/worktrees/agent-a8f4…`, `agent-ae69…` (tách nhầm từ commit cũ `1c75790`), không gộp.
- **Việc tiếp theo:** L12 phần hỏi lại + nhớ theo tài khoản cho từ khác nghĩa theo vùng; lỗi chung "Bố của tôi sinh năm nào?" trả quan hệ thay vì ngày sinh (S); P3.4 các trang còn lại (MemberProfile, TimeCapsulePage, TaskManagementPage…); P2.1 i18n phần còn lại; cache `relationshipEngine` sang platform (M).

## P3.4 useAsyncData đợt 2 (nhánh d0812b-eslint)
- Đã chuyển: AIChatGateway, PublicLayout, MemberProfile, MemberDashboard, ProfileDrawer, TimeCapsulePage, VietnamCalendarPage, BillingPage, TaskManagementPage. ESLint 59 → 34 cảnh báo.
- **Chưa thử trên trình duyệt** các trang trên. Đổi hành vi nhỏ: tải lại sau lưu không chờ xong; tải lại không xoá thông báo lỗi/thành công của thao tác trước (ProfileDrawer, VietnamCalendarPage trước đây xoá ngay thông báo thành công); MemberDashboard tải nền lỗi khi đã có dữ liệu chỉ báo dòng lỗi nhẹ (như cũ) còn lỗi lần đầu hiện ErrorState; AIChatGateway không tải lại ngữ cảnh khi đổi ngôn ngữ; PublicLayout đọc người dùng một lần lúc khởi tạo.
- Còn: 'startAudioRecording' không dùng ở TimeCapsulePage; các cảnh báo còn lại ngoài danh sách đợt này.

## Bàn giao đợt 08/12 (lượt 2)

- **main local = 35915f2** (chưa push). Gộp thêm: `d0812b-i18n` (19 thông báo lỗi `features/tree/api.js` qua i18n, khóa `tree.apiErrors.*`), `d0812b-chat` (sửa "<cách gọi> của tôi" ở `intents/selfOf.js`; L12 nghĩa theo vùng: `regionalSenses.js`, `regionalChoice.js`, `clanRegionRepository.js`, hỏi lại rồi nhớ theo tài khoản), `d0812b-eslint` (9 trang còn lại sang `useAsyncData`).
- **Số đo trên main:** Backend test xanh; e2e chính 200/200 + 7/7; accent 178/190 cờ tắt, 190/190 cờ bật; FE lint 0 lỗi/34 cảnh báo, test 254/254, build OK; gốc test và lint xanh.
- **Ghi chú:** cache `relationshipEngine`, `tableColumnsCache`, `tableExistenceCache` đã ở `platform/cache.js` từ `d09e97c` (danh sách "còn sót" ở lượt 1 lấy từ worktree tách nhầm commit cũ, không đúng). P2.1: `.jsx` không còn chuỗi giao diện viết cứng; còn `api/managerService.js` ("Yêu cầu API thất bại", "Đã hủy lưu quan hệ sau cảnh báo vi phạm."). `tree/api.js` dịch tại chỗ (dài thêm 2 dòng) thay vì trả mã lỗi cho UI dịch.
- **Chưa thử trên trình duyệt:** 9 trang P3.4 đợt 2 (đổi nhỏ: tải lại sau lưu không chờ; thông báo thành công không bị xóa khi tải lại; đổi ngôn ngữ không tải lại dữ liệu ở AIChatGateway, MemberProfile).

## Bàn giao đợt 08/12 (lượt 3)

- **main local** (chưa push) gộp thêm: `d0812c-vung` (nói rõ cách hiểu "mợ", hỏi lại ba/bà không dấu ở thông tin người, anh hai/chị hai theo vùng), `d0812c-l13` (L13: `conversationPronouns.js`, câu nối bằng pattern, 10 lượt hội thoại có dấu; `--min-conversation` nâng 7 → 17 ở ci.yml và CLAUDE.md), `d0812c-fe` (i18n `managerService.js`, ESLint 34 → 21).
- **Số đo trên main:** Backend test xanh; e2e chính 200/200 + 17/17; accent 185/196 cờ tắt, 196/196 cờ bật; check-file-size xanh; FE lint 0 lỗi/21 cảnh báo, test, build xanh.
- **Ghi nhận quy ước:** commit L13 `9bb3b37` vừa chuyển phần đại từ sang file mới vừa đổi hành vi (viết lại, không tách được rõ).
- **Chưa thử trên trình duyệt:** ArchivedMembersDialog, ClanFundPage, MembersPage, RelationSelectDialog, ManagerGenealogy (đổi cách tải/chọn).
- ~~`npx eslint .` ở Frontend còn 8 lỗi có sẵn trong tests/ và vite.config.js~~ Xong ở `d1012-fe`; `npm run lint` giờ quét cả thư mục. **S**

## Bàn giao đợt 24/12 (sửa giao diện sau đợt quét)

- **Nhánh `d2312-quet`** (chưa push, chưa gộp vào `tu-dong-2026-12-11`): Đợt 1–4 của `docs/KE_HOACH_SUA_GIAO_DIEN.md` đã sửa và kiểm trên trình duyệt; số đo và danh sách còn mở ở mục 6 của file đó.
- **Chưa làm:** Đợt 5 (sửa bộ dò, dữ liệu thử lớn cho `cap2_test`); chụp lại bộ ảnh mẫu `docs/anh/cay-0112`; thử điện thoại thật, Safari, Firefox.

## Ngày giờ Việt Nam ở Backend (nhánh `d2612-cx-gio`, 26/12)

- **Đã xong:** "hôm nay", tuổi, nhắc lịch, trạng thái sự kiện, thống kê quỹ tính theo giờ Việt Nam. Mã mới lấy ngày từ `shared/utils/vietnamDate.js`, cộng trừ ngày bằng `shared/utils/isoCalendar.js`; không dùng `CURDATE()` hay `new Date().getDate()` để lấy hôm nay. Cột DATE đã là ngày trên lịch, không đổi múi giờ lần nữa.
- **Còn dùng giờ máy chủ hoặc giờ DB** (sai từ 0h đến 7h sáng khi máy chạy UTC):
  - Chatbot: đếm ngày tới sự kiện, lần giỗ/sinh nhật kế tiếp, lọc 30 ngày khi sửa lịch (`chatbotController.js`, sau khi tách là `handlers/eventCommands.js`, `handlers/eventHandlers.js`). **S**
  - Trang quản trị: lọc ngày/tuần/tháng và biểu đồ 12 tháng (`modules/admin/**`). **S**
- ~~Nhắc lịch gửi ngay sau 0h giờ Việt Nam~~ Xong ở `c2e446f`: tác vụ nền chỉ gửi từ 7h sáng giờ Việt Nam, đổi giờ bằng biến `REMINDER_START_HOUR` (0–23).
- **Chưa kiểm:** múi giờ nhập của `scheduled_publish_at` (kỉ niệm hẹn giờ đăng).

## Xuất ảnh cây (nhánh `d2612-xuat-anh`, 26/12)

- **Đã xong:** khổ A4/A3/A2 và vừa cây, tiêu đề và chân ảnh, xuất theo nhánh, xem trước bố cục, cảnh báo chữ quá nhỏ, tự lùi độ nét theo giới hạn canvas, nén PNG trong worker. Phần tính ở `features/tree/model/export/`, phần vẽ ở `features/tree/utils/tree-editor/treeExport*.js`.
- **Đợt 2 (nhánh `d2612c-xuat-2`):** in ghép nhiều tờ, PDF tự viết, cây ít người phóng đầy trang, chiều giấy tự chọn, nút "Xuất nhánh này" trong bảng thông tin người, hủy được khi đang xuất, CSP cho font.
  - Chia tờ (`posterCuts.js`, `posterPlan.js`): hàng giấy cắt giữa hai đời; mỗi hàng tự chọn đường cắt dọc bằng quy hoạch động, ưu tiên ít thẻ bị cắt, rồi ít tờ. Mỗi tờ dùng ít nhất 55% bề rộng, nên thẻ nằm quá sát nhau vẫn có thể bị cắt (có đếm và báo). Các hàng cắt lệch nhau: dán xong từng hàng rồi mới dán hàng với hàng. Tối đa 150 tờ.
  - PDF (`pdfWriter.js`): mỗi trang là một ảnh. Có CompressionStream thì ảnh không mất nét (FlateDecode), không có hoặc worker hỏng thì dùng JPEG 0,92.
  - Worker nén ảnh có thời hạn chờ (15 giây cộng 1,5 giây mỗi triệu điểm ảnh); hỏng thì vẽ lại và nén trên trang.
- **Cây rất rộng vẫn tốn nhiều giấy:** 400 người trên A3 là 26 tờ (dài 8,5 m), 1.000 người là 59 tờ (gần 20 m) vì cách xếp hiện tại trải ngang. Cần kiểu xếp gọn riêng cho bản in (con xếp dọc, hoặc tách mỗi chi một phần). **M**
- **Chữ trong PDF là ảnh** nên không tìm hay chép được. Muốn có chữ thật phải nhúng font TTF vào PDF. **M**
- **Bảng cặp vợ chồng và hộp "Chọn thao tác"** chưa có nút "Xuất nhánh này"; phải mở "Thông tin" của một người. **S**
- **Ảnh đại diện ở máy chủ ngoài không cho CORS** không nhúng được: ảnh dùng chữ cái đầu và có thông báo. Muốn có ảnh thì phải tải qua backend.
- **Chưa kiểm:** Safari/iOS, Firefox, điện thoại thật, in ra giấy và ghép thật, mở PDF bằng Acrobat, `/api/media` với ảnh thật (DB thử không có, mới giả lập phản hồi). Ảnh rộng trên 16.384 px có thể không mở được ở một số phần mềm xem ảnh.

## Soát lỗi độc lập (nhánh `d2612-cx-soat2`, 26/12)

| Việc còn mở | Công sức |
| --- | --- |
| Hỏi quê "Quảng Nam" bỏ qua người ghi quê không dấu "Quang Nam" mà không nói (cố ý, có test). Nên thêm một câu "có N người ghi quê không dấu" | S |
| "Vũng Tàu" được trợ lý hiểu là Bà Rịa – Vũng Tàu, còn trang thống kê (`shared/utils/hometown.js`) thì không | S |
| Đổi ngày âm dùng giờ UTC+7 cho mọi năm nên lệch với lịch miền Bắc trước 1968 ở vài ngày (01/02/1965 bị tính là mùng 1 Tết Ất Tỵ, lịch thời đó là 02/02) | M |
| "Giỗ, sinh nhật sắp tới" ở trang thành viên không tự sang ngày mới khi mở trang qua nửa đêm; tải lại trang thì đúng | S |

## Module quản lý: việc còn mở sau đợt sửa 26/12 (nhánh `d2612-cx-mgrbug`)

Đã sửa: thông báo gửi sau commit, tạo thành viên trong một transaction, phạm vi dòng họ khi giao/hoàn thành việc và ở kho lưu trữ, ngày Việt Nam cho sự kiện, `READ COMMITTED` cho transaction quan hệ (TiDB đọc theo ảnh chụp lúc BEGIN nên khóa dòng họ trước đây không có tác dụng). Test SQL thật: `tests-integration/manager-safety.test.js`.

- **Khóa sửa cây tạm thời:** danh sách khóa so `expires_at > NOW()` nên lệch múi giờ khi Node và DB khác giờ (đọc quyền sửa đã có kiểm `created_at`). **S**
- **Còn thông báo không dấu trả cho client:** `genealogy/treeLayout.controller.js`, `treeRelations.controller.js`, `familyValidation.service.js`, `shared/utils/treeEditPermissions.js`, `shared/validation/schemas/genealogy.js`, `voice/backend/backendRoutes.js` (khoảng 45 câu). `invitations`, `me`, `auth` đã xong. **S**
- **ALTER/CREATE TABLE còn trong `manager/`:** `event.service.js`, `task.service.js`, `archive.service.js`, `memoryModeration.service.js` (đã có người xử lý phần lịch). **M**

## Lượt 26/12/2026 tối – cây đợt 3

Nhánh `d2612c-cay-3`, chưa push.

**Đã xong**

- **Chưa rõ còn sống hay đã mất** (`is_living` trống, không có ngày mất): không còn hiện như người đã mất. Mọi chỗ trên cây, ảnh xuất và bản in dùng chung `features/tree/model/livingStatus.js`; `tests/livingStatus.test.js` chặn file tự so `is_living`.
- **Cây lớn chưa kéo tay:** phần đang hiện được xếp gọn (`model/layout/compactLayout.js`). 1.500 người, mở lần đầu từ người đầu họ, 1280x800: từ 1 thẻ trong khung lên 13; bề ngang từ 204.880 px còn 4.920 px. Vị trí lưu vẫn theo hệ cả cây. Không xếp gọn khi trên 10% số người đã kéo tay, khi có thẻ kéo xa trên 6.000 px, hoặc khi bề ngang không hẹp đi ít nhất 20%.
- **Đường quan hệ dài:** tự thu phóng cho vừa (nhỏ nhất 0,22 trên máy tính, 0,46 trên điện thoại); chưa vừa thì có nút đi lần lượt từng người.
- **Đặt lại bố cục khi hàng đợi 10 giây chưa gửi:** thay đổi cũ không còn ghi đè (`layoutWriter.replaceLayout`).
- **Người vừa thêm** không còn đè lên thẻ khác. **Chạm thẻ đôi trên điện thoại** không còn bật nhầm form tạo người (lỗi có từ trước).
- "Xuất nhánh này" có ở bảng cặp vợ chồng và hộp "Chọn thao tác" (việc còn mở ở mục "Xuất ảnh cây" phía trên). Bảng xưng hô nghỉ theo `retryAfterSec` khi gặp 429. `treeRelations.js` và `ManagerGenealogy.jsx` xuống dưới 400 dòng.

**Còn mở**

| Việc | Công sức |
| --- | --- |
| Sổ gia phả (`genealogy-book/bookModel.js`, Backend `bookPdf.model.js`) coi người có `is_living = 1` nhưng đã có ngày mất là còn sống; cây thì coi là đã mất | S |
| `manager/model/accountForms.js` nạp người chưa rõ thành "còn sống", nên bấm lưu là ghi luôn; `events-tasks/model/taskMembers.js` cũng coi chưa rõ là còn sống | S |
| AI trích xuất người từ văn bản: không rõ thì mặc định "đã mất" (`genealogyAiDraft.js`, `normalizeAiLivingStatus`) | S |
| "Xóa bố cục nháp" chỉ xóa bản lưu ở trình duyệt; đường nối kéo trong 10 giây trước đó vẫn được gửi lên máy chủ. Cần chốt nút này có bỏ luôn phần chưa gửi không | S |
| Cây lớn đã kéo tay trên 10% vẫn trải rộng khi thu gọn. Cần cách xếp gọn mà vẫn giữ thứ tự người dùng đã đặt | M |
| Trang cây của quản lý trộn hai phông (phần đầu trang và phần cây). Cần chọn một quy ước | S |

**Chưa kiểm:** điện thoại thật, Safari, Firefox (mới thử bằng Chromium giả lập 390x844); kéo thẻ và lưu cây 1.500 người với máy chủ thật (mới thử với phản hồi giả).

## Lượt 26/12/2026 tối – soát xưng hô (nhánh `d2612c-cx-xungho`)

Đã sửa ở lõi (`genealogy/core`): con nuôi dưỡng, liên kết con riêng, hồ sơ thiếu giới tính, anh chị của cha mẹ chưa rõ giới, anh em họ qua hai nhánh trái vai, họ hàng của dâu rể và của cha mẹ kế. Test: `tests/kinship.*.test.js`, `genealogy.kinshipInLaw.test.js`.

**Lỗi ở `modules/chatbot` đã sửa** (nhánh `d2612c-xungho-chat`, 13 ca `todo` trong `kinship.review*.test.js` đã bỏ `todo`):

| Lỗi | Đã sửa ở |
| --- | --- |
| "Con ruột/Em ruột của tôi là ai?" trả không tìm thấy | `handlers/kinshipHandlers.js` `formatKinshipMatches`: nhánh `strict` lọc theo `kind === 'blood'`, nhãn không kết thúc bằng " họ", anh chị em phải `siblingKind === 'full'` |
| Con của hai anh em nuôi bị nói "cùng huyết thống" | `engine/relationshipPaths.js` trả thêm `kinshipKind`; `kinshipCheckHandler.js` `viaAdoption` xét trường này |
| Con nuôi, con riêng: nhãn đúng nhưng đường giải thích ghi "cha" | `engine/edgeLabels.js` `reverseEdgeType`: cạnh `adopted_*` đảo thành `adopted_parent`, `step_*` thành `step_father`/`step_mother`; thiếu giới tính thì lấy vai từ gia đình của cạnh |
| Chưa rõ thứ bậc nhưng giải thích chốt "em gái"/"chị gái" | `engine/clanGraph.js` `addSiblingEdges` dùng `graph.kinship.compareSiblingSeniority`; chưa đủ dữ liệu thì cạnh `sibling` (giải thích ghi "anh/chị/em"). Đã bỏ `compareSiblingOrder` (lùi về `display_order`, `id`) |
| "Cô/mợ/cha vợ" không ra người khi vùng gọi "o/mự/ba vợ" | `text/lexicon/kinship.js`: thêm `labels` cho cô, mợ, cô họ, cha vợ, cha chồng |
| "Anh trai/Chị gái tôi" bỏ sót người có nhãn "anh/em trai", "chị/em gái" | `kinshipTermService.js` `labelAlternatives`: hậu tố " trai"/" gái" áp cho mọi phần như " họ" |
| Đường dự phòng: 4 đời gọi "cụ ông"; họ xa cùng đời gọi "chú họ xa" | `vietnameseKinshipRules.js` `describeAncestor` (kỵ ông/kỵ bà, miền Nam ông sơ/bà sơ); `kinshipPathInterpreter.js` bỏ nhánh đổi độ lệch 0 thành -1 (test `chatbot.kinshipPathInterpreter` sửa theo: "em họ") |

Còn mở sau lượt này:

- **"Mự tôi là ai?" chưa được nhận** (mới thêm nhãn, chưa thêm cách viết "mự" vào `forms`). "Anh của X" khi thứ bậc chưa rõ (cạnh `sibling`) chưa được `relationshipExpressionResolver.js` chấp nhận: giữ vậy để không đoán. **S**
- **"Cha ruột/Mẹ ruột của tôi là ai?"** đi vào `find_parents` và trả 'chưa tìm thấy thành viên khớp với "ruột của tôi"'. **S**
- **Test `member.privateMemory.test.js` đỏ từ trước** (ca "AI viết tiểu sử và ngữ cảnh trợ lý không đọc kỷ niệm riêng tư"): bài test tìm câu SQL trong `chatbotContext.js`, nhưng câu đó đã chuyển sang `chatbot/openMemories.js` (vẫn lọc `visibility = 'clan'`). Cần sửa bài test trỏ đúng file. **S**
- **Đường dự phòng theo chuỗi cạnh vẫn gọi người ngoài huyết thống bằng nhãn ruột** khi lõi trả null (nhiều liên kết kế/nuôi nối tiếp: "ông nội" cho cha dượng của cha dượng). Nên thay bằng mô tả đường đi. **M**
- **Trợ lý chưa hiểu** "Con riêng của tôi", "Con nuôi của tôi", "Cha nuôi của tôi là ai". **S**
- **Một chiều có nhãn, chiều ngược trống:** người thân của vợ khác của chồng ("bố vợ của chồng") và vài quan hệ dâu rể qua ba cuộc hôn nhân. **M**
- **Con riêng mà không ghi cha/mẹ ruột:** cả hai người trong gia đình thành cha dượng và mẹ kế; hai con riêng cùng nhà thành "anh em kế" dù có thể là ruột. Nên hỏi khi nhập ai là cha/mẹ ruột. **M**

**Cần chủ dự án xác nhận cách gọi** (mã giữ như cũ):

1. Chồng của cô, dì ở miền Bắc: "chú" (như `customs/knowledgeKin.js`) hay "dượng" (lõi đang dùng cho cả ba miền)?
2. Con vợ ba gọi vợ hai của cha: "mẹ cả" (đang dùng), "mẹ hai", "dì" hay "mẹ kế"? Hai người vợ gọi nhau: "vợ của chồng" (đang dùng) hay "chị cả/em"?
3. Vợ cả của ông khi bà ruột là vợ thứ: "bà kế" (đang dùng), "bà cả" hay "bà"?
4. Vợ/chồng của bác ở miền Bắc: "bác gái/bác trai" (đang dùng) hay "bác dâu/bác rể"?
5. Anh em họ qua cả bên nội lẫn bên ngoại mà vai trái nhau: ưu tiên bên nội, bên gần hơn, hay giữ "anh/em họ" (đang dùng)?
6. Anh chị em của kỵ trở lên và vợ/chồng họ: "cụ chú" (đang dùng chung từ cụ trở lên) hay "kỵ chú" (Bắc, Trung), "cố chú/sơ chú" (Nam)?
7. Hai gia đình cùng cha đều chưa ghi mẹ: "cùng cha khác mẹ" (đang dùng) hay chỉ "anh/em" kèm ghi chú chưa rõ mẹ?

## Lượt 26/12/2026 tối – trợ lý đợt 2 (nhánh `d2612c-chat-6`)

Đã sửa: kỷ niệm hẹn giờ không bị trợ lý kể sớm, người chuyển họ hỏi được đúng họ mới, thứ tự con của người có nhiều đời vợ, đếm người còn sống theo đời, "già" bị sửa nhầm thành "gia". Bộ đo thêm họ Phan 7 đời (`scripts/chatbot-e2e/datasetWide.js`, `casesWide.js`).

| Việc còn mở | Công sức |
| --- | --- |
| Đo trên 30 câu mới viết sau cùng: đúng 12 câu trước đợt này, 16 câu khi vừa sửa xong. Câu nói tự nhiên mà bộ đo chưa có vẫn trượt nhiều; nên thu câu thật của người dùng rồi mới sửa tiếp | L |
| Chưa hiểu "cháu dâu", "cháu rể", và chuỗi qua cháu ("chồng của cháu gái tôi", "vợ của cháu trai tôi") | M |
| Chưa hiểu "con Yến", "thằng Bách" (con/thằng + tên), "bà nội bầy trẻ", và "bà", "ông" đứng một mình thay cho người vừa nhắc | M |
| Chưa hiểu "Trong số đó ai còn sống?" sau một danh sách; mới có con nuôi, con trai, con gái, con cả, con út | S |
| "Còn anh trai cô ấy?" (câu nối thiếu phần hỏi, có đại từ) chưa hiểu | S |
| "Anh em họ đời thứ ba của tôi" bị đọc thành tên người. Cần chốt cách đếm đời họ trước khi làm | M |
| "Cậu út tôi" khi chỉ có một cậu mà cậu không phải con út: vẫn trả "chưa tìm thấy", theo ca có sẵn "cô út" trong bộ đo. Cần chốt "út" tính trong các cậu hay trong cả nhà ngoại | S |
| "Bố" của con nuôi: hỏi cha của người chỉ có cha nuôi thì trả "chưa tìm thấy". Làm cùng danh sách ca nuôi/kế/ruột của lượt soát xưng hô | S |
| Có hai vợ thì "vợ tôi" trong câu ghép hỏi lại đúng, nhưng "vợ của cháu nội tôi" còn đưa cả người nữ vào lựa chọn | S |
| Tác giả không nghe được kỷ niệm riêng tư hoặc hẹn giờ của chính mình qua trợ lý (cố ý: câu trả lời được lưu và có thể gửi cho Groq) | – |
| Tài khoản không có hồ sơ chính mà nối với hai họ thì chỉ hỏi được họ của liên kết đầu tiên, giống các trang thành viên khác | M |

**Chưa kiểm:** hỏi trên trình duyệt và trên DB thật; câu đi qua Groq (bộ đo tắt Groq).

## Duyệt sự kiện chung của dòng họ (nhánh `d2612c-qd-sukien`, 26/12)

Đã làm: thành viên thường tạo/sửa lịch chung thì chờ trưởng họ duyệt (`calendar/calendarApproval*.js`, khung "Sự kiện chung chờ duyệt" trên trang lịch của quản lý). Phải chạy `2026_12_26_calendar_events_approval.sql` trước khi đưa mã lên.

Còn mở:

- Chưa thử trên trình duyệt và chưa có test tích hợp với MySQL thật cho luồng gửi – duyệt – từ chối. **S**
- Thành viên sửa sự kiện chung đã duyệt thì bản cũ ẩn với cả họ cho tới khi duyệt lại; bị từ chối thì sự kiện thành lịch riêng của người tạo (không tự trở về bản đã duyệt trước đó). Muốn giữ bản cũ hiện trong lúc chờ thì cần bảng lưu bản nháp. **M**
- Trợ lý tạo lịch qua chat vẫn luôn là lịch cá nhân; chưa có câu lệnh "tạo sự kiện cho cả họ". **S**
- Sự kiện ở bảng `events` (khu Sự kiện & công việc) chỉ quản lý tạo nên không qua duyệt.

## Cây nhiều người cùng sửa – việc tiếp theo (nhánh `d2612c-dong-bo-cay`, 26/12)

**Đã có:** số phiên bản cây giữ trong bộ nhớ (`Backend/src/modules/genealogy/treeRevision.js`), tăng trong `emitTreeUpdated`;
`GET /api/tree-revision`; đáp ứng tải cây (`/api/manager/tree`, `/api/member/dashboard`) trả kèm `revision`; sự kiện socket
`tree_updated` kèm `revision` và `previous_revision`. Trình duyệt hỏi số khi tab được mở lại/được focus và mỗi 50 giây khi tab
đang hiện (`useTreeRevisionWatch`); đang mở form, đang lưu, đang kéo hoặc còn bố cục chưa gửi thì hoãn tải lại và hiện dòng báo.

| Việc | Cỡ |
|---|---|
| Chống ghi đè khi sửa người (409 `PERSON_CHANGED`): bảng `people` chưa có `updated_at`. Cần migration thêm cột `updated_at TIMESTAMP ... ON UPDATE CURRENT_TIMESTAMP`, trả cột này khi tải cây, form sửa gửi kèm, `treePerson.service.update` từ chối khi không khớp, giao diện báo "người khác vừa sửa, đã tải bản mới" | M |
| Đường ghi chưa làm số tăng vì không gọi `emitTreeUpdated`: quản lý duyệt/sửa/lưu trữ/khôi phục thành viên (`manager/member.controller`), thành viên tự sửa hồ sơ, gộp người trùng, chuyển dòng họ, lệnh ghi của trợ lý. Trước đây các đường này cũng không báo socket. Thêm `emitTreeUpdated` (hoặc `bumpTreeRevision`) ở từng controller | M |
| Số phiên bản mất khi tiến trình khởi động lại (Render ngủ rồi dậy): mỗi trình duyệt đang mở tải lại cây đúng một lần. Muốn bỏ lần tải thừa này thì lưu số vào DB (cần migration) | S |
| Lưu bố cục khi socket rớt: phản hồi lưu chưa trả `revision`, nên lần hỏi kế tiếp thấy số đổi và tải lại cây một lần dù chỉ có mình sửa. Trả `revision` + `previous_revision` trong phản hồi lưu bố cục để trình duyệt ghi nhận luôn | S |
| Góc nhìn riêng của từng người (vị trí khung nhìn, mức thu phóng, nhánh đang gập, chế độ hiển thị) lưu ở trình duyệt theo tài khoản + dòng họ, không gửi lên máy chủ và không phát cho người khác | M |
| Bố cục chung chỉ quản lý lưu, và chỉ khi bấm "Lưu bố cục": bỏ tự lưu sau 10 giây cho bố cục chung; người khác kéo thẻ chỉ đổi trên máy mình (bố cục nháp cục bộ), có nút "Về bố cục chung" | L |
| Sửa theo từng ô: form sửa người chỉ gửi các ô đã đổi (PATCH từng trường), máy chủ so từng ô với bản gốc; hai người sửa hai ô khác nhau của cùng một người thì cả hai đều được giữ, cùng một ô thì mới báo 409 | L |
| Trang quản trị (`GenealogyManagement.jsx`) chưa dùng `useTreeRevisionWatch`: vẫn tải lại ngay khi có socket, không hỏi định kỳ | S |
| Người đang mở form mà chọn "Tải lại" trên dòng báo: chưa giữ lại chữ đang gõ để so với bản mới | M |

**Chưa kiểm:** chưa chạy trên trình duyệt với hai tài khoản thật và chưa chụp ảnh dòng báo ở 390x844 / 1280x800; mới có unit test.

## Lượt 26/12/2026 tối – chạy bộ Playwright (nhánh `d2612c-e2e-chay`)

Đã sửa: phiên hết hạn mở trang trong ở bản dev bị đưa về `/` thay vì `/login?redirect=…` (`ProtectedRoute` xóa phiên ngay lúc render, StrictMode render lần hai thấy đã mất phiên). Thêm chín file `e2e/tests/*.d3.spec.mjs`.

| Việc còn mở | Công sức |
| --- | --- |
| Cây, 1280x800: chọn một kết quả tìm kiếm thì thẻ được đánh dấu nhưng nằm dưới mép cửa sổ, trang không tự cuộn tới. Bài `tree.d3.spec.mjs` "chọn kết quả tìm kiếm…" đang để `test.fixme`; cần chốt là lỗi mã hay bài test đòi quá | S |
| Cây: Playwright không bấm được nút "Thu gọn nhánh con" trên thanh công cụ của thẻ (nút không đứng yên rồi bị gỡ khỏi DOM). Bài "thu nhánh của Quản…" đang để `test.fixme`; chưa rõ nguyên nhân | S |
| `cd e2e && npm test` dừng ngay nếu cổng 4010 đã có máy chủ LLM giả chạy sẵn (`reuseExistingServer: false`) | S |

## Lượt 26/12/2026 đêm – việc còn mở sau khi gộp

- Phiên hết hạn rồi mở `/user/calendar`: trên CI (bản build) vẫn về trang chủ thay vì `/login?redirect=%2Fuser%2Fcalendar`; bài `e2e/tests/navigation.d3.spec.mjs` đang để `test.fixme`. Xem `Frontend/src/shared/components/ProtectedRoute.jsx`.
- Tìm kiếm trên cây không cuộn tới thẻ nằm dưới mép cửa sổ; nút "Thu gọn nhánh con" không bấm được bằng Playwright (hai bài `tree.d3` đang `test.fixme`).
- `e2e npm test` dừng khi cổng 4010 đã có máy chủ LLM giả chạy sẵn (`reuseExistingServer: false`).
- Sổ gia phả (`bookModel.js`, `bookPdf.model.js`) còn ưu tiên `is_living` trước ngày mất, lệch quy tắc chung ở `shared/utils/livingStatus.js`.
- Nhập GEDCOM chạm giới hạn gói: máy chủ chưa trả `billing` nên câu báo chưa có số.
- Admin gọi `GET /api/calendar/events/pending` không nêu `clan_id` vẫn nhận danh sách của họ mặc định; sửa phải đi cùng Frontend.
- `/api/member/chat` không còn giao diện nào gọi, chưa gỡ route và test.
- Số phiên bản cây chưa tăng ở các đường ghi không qua `emitTreeUpdated` (duyệt/lưu trữ thành viên, gộp trùng, chuyển họ, lệnh ghi của trợ lý); chống ghi đè khi sửa người cần cột `people.updated_at` (migration).
- Đăng nhập mạng xã hội: lần đầu gắn Google thì mật khẩu cũ bị vô hiệu cho MỌI tài khoản (chưa có cờ email đã xác minh); Facebook không tự gắn theo email. Chờ chủ dự án quyết có thêm cột `email_verified` không.

## Lượt 26/12/2026 khuya – 10 nhánh `d2612c-f-*` đã gộp

Đã làm trong lượt này (không còn mở): bỏ lệnh tạo/sửa bảng lúc chạy ở sự kiện quản lý, khóa sửa cây, đánh giá và lịch sử chat, thích và bình luận; `RUN_MIGRATIONS_ON_START` chạy cả file .sql; số phiên bản cây tăng ở các đường ghi của quản lý thành viên và hồ sơ tự sửa; lưu bố cục trả `revision`; GEDCOM chạm giới hạn trả `billing` + `over_by`; Sổ gia phả (giao diện và PDF) theo quy tắc còn sống/đã mất chung; tìm trên cây dời khung nhìn tới thẻ; `e2e npm test` dùng lại được LLM giả ở cổng 4010; bản in gập không đặt khối con trước tờ cha; PDF gập có mục lục bấm được; trợ lý hiểu "cháu dâu/cháu rể", "con nuôi/con riêng/cha mẹ nuôi của tôi", "Trong số đó ai còn sống?", "Còn anh trai cô ấy?".

| Việc còn mở | Ghi chú |
| --- | --- |
| Chạy `database/migrations/2026_12_27_posts_indexes.sql` trên DB thật | Chỉ thêm 2 chỉ mục cho bảng `posts`; chờ chủ dự án duyệt. `2026_12_27_member_tree_edit_keys.sql` không đổi gì trên DB thật (bảng và cột đã có) |
| Phiên hết hạn mở `/user/calendar` về trang chủ trên CI | CI chạy bản dev chứ không phải bản build (ghi chú cũ ở trên sai chỗ này); ở máy bài xanh cả dev lẫn build. Cần tải trace của lần CI đỏ. Bài vẫn `test.fixme` |
| Nút "Thu gọn nhánh con": bài e2e vẫn `test.fixme` | Ở máy bấm được, chưa tái hiện; nghi bài rê chuột lúc cây còn tự canh khi mới mở |
| Bản in gập cây rất lớn tốn thêm giấy | Sau khi buộc khối con đứng sau tờ cha: cây 2000 người, A4 chữ 10pt từ 45 lên 54 tờ. Muốn giảm phải đổi thứ tự xếp khối |
| PDF có mục lục: chưa mở thử bằng Acrobat và Chrome | Mới kiểm cấu trúc bằng test |
| Góc nhìn riêng trên cây: mới nhớ mức thu phóng | Chưa nhớ vị trí khung nhìn, chưa có nút "Về góc nhìn mặc định"; gập/mở nhánh làm mất mức đã nhớ |
| Trang quản trị chưa theo dõi số phiên bản cây | Cần Backend trả `revision` ở đường tải cây của admin và `GET /api/tree-revision` nhận `clan_id` |
| Số phiên bản cây ở các đường ghi còn lại | Gộp người trùng, nhập GEDCOM, lệnh ghi của trợ lý, duyệt nội dung: chưa soát |
| Trợ lý: "con Yến", "thằng Bách"; lọc giới cho "vợ của con tôi", "chồng của em tôi"; "cháu dâu của ông Hòa" | Chưa làm |
| Trợ lý: "cháu" đang hiểu rộng (cả cháu bên anh chị em, cháu họ) | "Vợ của cháu trai tôi" hỏi lại giữa nhiều người hơn trước; cần chủ dự án chốt |
| Trợ lý: "con riêng của tôi" trả cả con riêng của vợ/chồng | Cần chốt có tách hai nghĩa không |
| Trợ lý: câu nối có đại từ mà lượt trước có nhiều người hợp thì nay hỏi lại | Trước đây lấy người đứng đầu; đổi hành vi có chủ ý |
| Schema kiểm đầu vào cho `/api/chatbot` | Chưa làm |
| Form "Hồ sơ cần bổ sung": tiêu điểm vào ô còn thiếu, tiêu đề thẻ trình duyệt, hỏi trước khi đóng hồ sơ đang gõ dở | Đã viết, có test hàm thuần, chưa bấm thử trên trình duyệt |
| `docs/API_LIST.md`, `docs/huong-dan/` | Chưa đối chiếu lại với mã |

Các việc trên (trừ phần cần trình duyệt và phần chờ chốt) đã có đề cho Codex ở `CAP2-wt\codex-ke-hoach` (14 việc).
