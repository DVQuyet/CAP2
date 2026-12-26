# Việc 18 — Cây: admin tải cây có số phiên bản, hỏi số theo dòng họ đang xem
Kết quả: XONG
Cần người chạy migrate: không

## Đã sửa
| File | Số dòng trước | Số dòng sau | Sửa gì |
|---|---:|---:|---|
| Backend/src/modules/admin/adminClan.controller.js | 125 | 125 | Trả revision theo ID của họ đã tải thành công. |
| Backend/src/modules/genealogy/treeRevision.controller.js | 19 | 19 | Cả hai đường hỏi phiên bản trả 400 khi admin gửi ID sai. |
| Backend/src/modules/genealogy/treeRevisionClan.js | 0 | 17 | Kiểm tra ID bằng v.id và dùng lại hàm tìm họ sẵn có theo quyền. |
| Backend/tests/treeRevision.adminClan.test.js | 0 | 78 | Thêm 6 ca hồi quy với DB giả. |

## Test đã thêm
Dùng họ 4, họ 9 và các vai trò từ `treeRevision.test.js`, cấu trúc cây từ `memberTree.service.js`.
Trước khi sửa, hai ca lỗi là tải cây admin thiếu revision và admin gửi clan_id=abc nhận 200.
Bốn ca đã đạt từ đầu gồm admin chọn họ hoặc dùng mặc định, họ không tồn tại trả 404, quản lý và thành viên đều bỏ qua clan_id kể cả khi sai.

## Lệnh đã chạy thật và kết quả
Từ Backend, đặt `$env:NODE_PATH=(Resolve-Path ../../cx-tudong/Backend/node_modules).Path` để dùng thư viện sẵn có.
- `node --require ./tests/setup.env.js --test --test-isolation=none tests/treeRevision.adminClan.test.js` trước sửa pass 4, fail 2, sau sửa pass 6, fail 0.
- `node --require ./tests/setup.env.js --test "tests/treeRevision*.test.js"` pass 28, fail 0.
- `node scripts/check-file-size.js` đạt, 0 file vượt 400 dòng.
- `node scripts/check-accent-strip.js` đạt, 0 dòng ở 0 file.
- `npm.cmd test` pass 2322, fail 0, todo 5 (mã thoát 0, 2327 ca).

## Chưa làm, chưa kiểm được
Kiểm thử dùng DB giả. Chưa chạy giao diện hoặc tích hợp với DB thật.

## Thấy cần sửa nhưng ngoài phạm vi (không sửa)
`getTreeRevisionAPI()` ở Frontend chưa gửi clan_id. Khi bật hỏi phiên bản nền cho admin, cần truyền ID họ đang xem.
Không phụ thuộc việc 17 ở Frontend. Cả hai API dùng chung controller từ `treeRouteChains.js`. Không thay đổi cách tăng phiên bản.
