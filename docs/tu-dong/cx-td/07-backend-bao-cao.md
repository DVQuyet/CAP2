# CAP2 đợt 2 — Backend trích xuất AI và các việc tiếp theo

Nhánh `cx-plus-backend-07` được tạo từ `cx-tudong` ở `d801a31`. Các commit lưu cục bộ trong worktree riêng.

| Việc | Commit | Kết quả |
|---|---|---|
| 07 Backend | `657ad88`, `ff0e06d`, `221da39` | API trích xuất trả `null` khi chưa rõ, `1` khi còn sống và `0` khi đã mất. Năm/ngày mất hợp lệ xác định tình trạng nếu thiếu lời khai. Lời khai còn sống rõ ràng bỏ ngày/năm mất đi kèm, cùng quy ước bản nháp. AI không phản hồi và AI trả sai định dạng có cảnh báo riêng. API tạo hồ sơ báo theo tình trạng đã lưu. |
| 10 | `cb95d3b` | Hiểu cách gọi trước tên, ưu tiên nam với “thằng”, hỏi lại khi tên và quan hệ “con của” đều khớp dữ liệu. |
| 12 | `69081c6` | Bổ sung lọc giới tính cho vợ/chồng của con và anh chị em. Liệt kê cháu dâu/rể của người được gọi tên và đếm theo người hỏi. |
| 14 | `b467170` | Năm route ghi của chatbot dùng schema chung. Giữ cách cắt câu dài và dùng lại quy tắc đánh giá hiện có. |
| 46 | `e73dc97` | Route và bảng tài liệu khớp Auth 14/14, Lời mời 5/5, Calendar 8/8, Admin 25/25. Hai API quỹ thành viên trong mục cuối vẫn chưa có route tương ứng. |
| 52 | `4b6faed` | Gỡ GET/POST `/api/member/chat`, quyền, controller riêng và test của controller đó sau khi không tìm thấy nơi gọi trong Frontend, e2e và script Backend. Bắt đầu sau khi Team báo xong việc 50 ở `33d82fc`. |

## Kiểm tra

- Test trích xuất đỏ trước khi sửa vì Backend bỏ trường `is_living`. Test tạo hồ sơ cũng đỏ vì API báo đã mất cho cả người còn sống và người chưa rõ. Sau sửa, nhóm trích xuất và tạo hồ sơ đạt 21/21 với mock.
- Bản nháp gửi `"unknown"` qua `createPersonAPI`. Test tạo hồ sơ xác nhận DB giả nhận `null` và thông báo ghi chưa rõ. Giá trị `null` trực tiếp trên API tạo hồ sơ vẫn theo mặc định cũ là còn sống. Nhóm test đích Frontend đạt 22/22.
- Bộ Backend đầy đủ trên `4b6faed` đạt 2321 ca, 5 TODO, 0 lỗi. Commit thông báo tạo hồ sơ sau đó được kiểm lại bằng nhóm 21 ca trên `221da39`.
- Bộ chatbot chuẩn đạt 219/219, hội thoại 57/57, bộ câu có dấu 750/750. Kiểm tra xử lý dấu và cỡ file đạt.
- Test đích schema và ma trận quyền đạt 62/62 trước khi gỡ route cũ. Test đích AI, quyền, route ghi, tiêu đề hội thoại và giới hạn lượt gọi đạt 56/56 sau khi gỡ.
- Frontend đạt 1131/1131, `npm.cmd run lint` và `npm.cmd run build` đạt.

## Phối hợp

- Việc 54 đã có commit `0766401` của worker phụ trách hướng dẫn. Kiểm tra tên nút độc lập trên nền tìm thấy “Thêm lịch cá nhân” là cách ghi cũ. Worker đó đã cập nhật hướng dẫn.
- Việc phiên bản cây và GEDCOM do Team giữ. Các bước kiểm dùng cấu hình test, fixture và mock. Chưa gộp nhánh hoặc chạy trên môi trường triển khai.
