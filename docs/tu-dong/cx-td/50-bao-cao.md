# Việc 50 — Cây: số phiên bản tăng ở các đường ghi còn lại (gộp trùng, GEDCOM, lệnh của trợ lý, duyệt)
Kết quả: XONG
Cần người chạy migrate: không
## Đã sửa
Các đường mới chỉ báo sau commit. Giữ nguyên HTTP, thứ tự ghi và quyền. Đường dẫn trong bảng tính từ `Backend/`.

| File | Số dòng trước | Số dòng sau | Sửa gì |
|---|---:|---:|---|
| src/shared/treeUpdate.controller.js | 0 | 18 | Chuyển nguyên hàm treeChanged và send để dùng chung |
| src/modules/manager/member.controller.js | 213 | 198 | Gọi lại hai hàm đã chuyển |
| src/modules/manager/moderation.controller.js | 185 | 180 | Báo khi duyệt tài khoản hoặc hồ sơ |
| src/modules/manager/moderation.service.js | 295 | 295 | Trả riêng mã họ khi duyệt trúng dòng |
| src/modules/admin/adminAccount.controller.js | 90 | 61 | Giữ điểm gọi hai hàm tạo tài khoản |
| src/modules/admin/adminAccount.service.js | 205 | 205 | Bổ sung họ khi chỉ đổi trạng thái làm ẩn hoặc hiện người |
| src/modules/admin/adminClan.controller.js | 125 | 98 | Giữ điểm gọi tạo họ |
| src/modules/admin/adminCreation.controller.js | 0 | 71 | Chuyển ba hàm tạo của admin, báo khi thêm người hiện trên cây |
| src/modules/clan/clan.controller.js | 97 | 95 | Tách tham số hồ sơ, báo khi đăng ký họ kèm quản lý |
| src/modules/me/me.controller.js | 48 | 46 | Báo tạo hoặc sửa hồ sơ |
| src/modules/me/me.service.js | 376 | 364 | Xác định họ và hành động, không đưa vào HTTP |
| src/modules/me/profilePerson.service.js | 0 | 31 | Chuyển phần lưu hồ sơ, đọc changedRows hoặc affectedRows từ cùng lệnh UPDATE |
| tests/treeRevision.writePaths2.test.js | 0 | 263 | 40 ca DB giả |

## Đối chiếu đường ghi
- `adminAccount.repository` → `adminAccount` đã báo sửa hồ sơ, chuyển họ, lưu trữ. Trước thiếu tạo tài khoản, tạo quản lý, đổi trạng thái hiện/ẩn và `adminClan.createClan` kèm quản lý. Đã nối.
- `adminContent.repository` ghi động vào people → `adminContent.updateMember/deleteMember` đã báo.
- `auth.register` thêm người nhưng tài khoản mặc định pending theo database/schema/init.sql. Cả ba màn cây dùng ACTIVE_TREE_MEMBER_WHERE_SQL, nên chỉ báo khi được kích hoạt.
- `clan.registerClanWithManager` và `me.repository` → `me.updateMyProfile` trước chưa báo, đã nối cả tạo và sửa.
- `moderation.repository` → `approveProfileUpdate` áp dụng ảnh/tiểu sử và `approveUser` làm hiện người, trước thiếu, đã nối. Từ chối, duyệt bài và kỷ niệm không đổi hồ sơ hiển thị.
- `gedcomImport.repository` và `gedcomMerge.repository` → `gedcomCommit` → `gedcomPreview.commit` ĐÃ CÓ SẴN một lần phát sau commit, bỏ qua phát lại. `duplicates` chỉ tìm và đánh dấu bỏ qua.
- `relationCommand.repository` và `relationBatch.repository` ghi families, children, đời → `treeRelations` liên kết/tạo/sửa gia đình/thêm con, `genealogyAudit.recomputeGenerations`, GEDCOM, `tree`, `member` và `memberProfile` đã báo. Không tìm thấy lệnh ghi quan hệ trong chatbot.
- `treePerson.repository` → `tree.createPerson/updateTreePerson/deleteTreePerson` đã báo. `treeLayout.repository` → `treeLayout` đã gọi announceTreeChange cho vị trí và bố cục.
- `manager/member.repository` → `member` đã báo tạo, sửa, quan hệ, lưu trữ, khôi phục. `personDeletion` → `memberArchive` → `member` đã báo xóa vĩnh viễn từng mục và cả kho.
- `memberProfile.updateProfile/proposeProfileUpdate` đã báo thay đổi áp dụng ngay. Không thêm báo cho bản chờ duyệt, mật khẩu, email, góc nhìn account_people, họ trống hoặc tài khoản chưa gắn người trên cây.
## Test đã thêm
`tests/treeRevision.writePaths2.test.js` kiểm tra tăng đúng 1 sau commit, đúng họ và socket, lỗi commit không tăng cho từng nhánh mới.
- Đã thấy đỏ cả 10 ca thành công trước sửa rồi xanh. Bốn lượt lần lượt pass/fail 6/2, 17/4, 26/2, 33/2. Các ca lỗi và không đổi đã xanh từ đầu.
- Duyệt tài khoản, duyệt hồ sơ, admin kích hoạt/ẩn người lấy dữ kiện từ moderation.approveUser, moderation.race và admin.partialUpdate.
- Admin tạo quản lý, tài khoản, họ kèm quản lý và đăng ký họ lấy từ admin.refactor, passwordWritePaths và me.clanScope. Tạo/sửa hồ sơ lấy từ profile.accountSafety.
- GEDCOM tạo/gộp, gửi lại và rollback xanh ngay, dùng genealogy.gedcomCommit. Cố định giờ theo treeRevision.test.js.
## Lệnh đã chạy thật và kết quả
Từ `Backend/`, mỗi file một tiến trình. Tổng 150 ca khác nhau đều qua.
- `node --require ./tests/setup.env.js --test --test-isolation=none tests/treeRevision.writePaths2.test.js` → ℹ pass 40, ℹ fail 0
- `node --require ./tests/setup.env.js --test --test-isolation=none tests/treeRevision.writePaths.test.js` → ℹ pass 9, ℹ fail 0
- `node scripts/check-file-size.js` → Kiểm tra cỡ file xanh: 0 file >400 dòng, đều trong danh sách.
- `git diff --check` → không có lỗi.
- `node --require ./tests/setup.env.js --test --test-isolation=none "tests/$name.test.js"` → từng file ℹ fail 0, ℹ pass theo tên bên dưới.
- admin.refactor 8, admin.partialUpdate 8, moderation.race 32, moderation.approveUser 6, moderation.reviewVersion 7, member.pendingProfile 3.
- profile.accountSafety 8, me.clanScope 10, me.birthDate 1, genealogy.gedcomLimitBilling 2, accounts.emailCase 2, passwordWritePaths 14.
## Chưa làm, chưa kiểm được
Không có đường ghi quan hệ của trợ lý hoặc gộp người độc lập để nối. Không chạy DB thật, toàn bộ test, lint, build hay trình duyệt.
## Kiểm lại khi tiếp nhận

- Bổ sung điều kiện để GEDCOM bỏ qua toàn bộ bản ghi không tăng số phiên bản, kèm ca hồi quy DB giả.

## Thấy cần sửa nhưng ngoài phạm vi

- `invitationAccept.service` có thể kích hoạt tài khoản cũ đã gắn người. Đường này ghi tài khoản, liên kết họ và lời mời, nằm ngoài nhóm controller/service được nêu và chưa báo cây.
