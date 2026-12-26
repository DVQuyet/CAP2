# Việc 21 — Cây: trang quản trị theo dõi số phiên bản như trang quản lý
Kết quả: XONG MỘT PHẦN

Cần người chạy migrate: không

## Đã sửa
| File trong Frontend | Số dòng trước | Số dòng sau | Sửa gì |
|---|---:|---:|---|
| src/features/admin/pages/GenealogyManagement.jsx | 394 | 338 | Truyền clan, revision, watchRevision và đặt lại trình sửa khi đổi họ |
| src/features/admin/pages/useAdminTree.js | 0 | 78 | Tách tải cây, chỉ nghe socket trực tiếp khi thiếu phiên bản, hủy hẹn giờ khi đổi họ hoặc chế độ |
| src/features/tree/treeRevisionApi.js | 17 | 17 | Thêm clan_id khi nhận clanId |
| tests/adminTreeRevisionWatch.test.js | 0 | 64 | Kiểm tra API và hook quản trị với dữ liệu giả |

## Test đã thêm
Ba ca trong adminTreeRevisionWatch.test.js kiểm tra đường dẫn có và không có clan_id, quyết định theo dõi gồm cả phiên bản 0, chuyển họ và dọn socket. Dữ kiện dựa trên getAdminClanTree, normalizeRevision và bộ lọc tree_updated của trang cũ. Đã thấy cả ba đỏ trước khi sửa, trong đó hai ca chưa nạp được hook mới.

## Lệnh đã chạy thật và kết quả
Trong Frontend
- `node --test tests/adminTreeRevisionWatch.test.js` trước sửa pass 0, fail 3. Sau sửa pass 3, fail 0.
- `node --test tests/treeRevision.test.js` pass 14, fail 0.
- `npx --offline eslint src/features/admin/pages src/features/tree/treeRevisionApi.js tests/adminTreeRevisionWatch.test.js` bị PowerShell chặn npx.ps1.
- `npx.cmd --offline eslint src/features/admin/pages src/features/tree/treeRevisionApi.js tests/adminTreeRevisionWatch.test.js` mã thoát 0.
- `npm.cmd run lint` mã thoát 0.
- `npm.cmd run check:css` mã thoát 0.

## Chưa làm, chưa kiểm được
Chưa chạy toàn bộ npm test, build, trình duyệt hoặc tích hợp Backend. Cần việc 18 trả revision và nhận clan_id cho quản trị. Việc 17 ở e145f72 chưa có trên nền d801a31.

## Thấy cần sửa nhưng ngoài phạm vi (không sửa)
Cả d801a31 và e145f72 đều gọi getTreeRevisionAPI() không đối số trong useTreeRevisionWatch.js. Đề cấm sửa file này. Khi tích hợp sau việc 17, cần truyền clanId vào lời gọi trong ask và thêm clanId vào danh sách phụ thuộc useCallback. Hiện truy vấn định kỳ và khi mở lại tab chưa chỉ rõ họ quản trị đang xem.
