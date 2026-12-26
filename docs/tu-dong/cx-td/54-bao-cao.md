# Việc 54 — Tài liệu: soát 9 bài hướng dẫn sử dụng cho khớp giao diện thật
Kết quả: XONG
Cần người chạy migrate: không
## Đã sửa
| File | Số dòng trước | Số dòng sau | Sửa gì |
| --- | ---: | ---: | --- |
| README.md | 35 | 35 | 5 dòng: thống nhất “kỉ niệm” |
| 01-bat-dau.md | 62 | 62 | 0; không thấy sai/thiếu qua đối chiếu nguồn |
| 02-cay-gia-pha.md | 110 | 110 | 1 dòng: mô tả đúng nút tạo khóa sửa có số lượng thay đổi |
| 03-xuat-anh-va-in.md | 66 | 66 | 0; không thấy sai/thiếu qua đối chiếu nguồn |
| 04-tro-ly-hoi-dap.md | 69 | 69 | 0; không thấy sai/thiếu qua đối chiếu nguồn |
| 05-lich-va-nhac-viec.md | 75 | 75 | 2 dòng: chỉ dẫn đúng nút “Thêm lịch”; thống nhất “kỉ niệm” |
| 06-bang-tin-ky-niem.md | 70 | 70 | 7 dòng: thống nhất “kỉ niệm” |
| 07-quy-dong-ho.md | 59 | 59 | 0; không thấy sai/thiếu qua đối chiếu nguồn |
| 08-quan-ly-dong-ho.md | 101 | 101 | 0; không thấy sai/thiếu qua đối chiếu nguồn |
| 09-cau-hoi-thuong-gap.md | 145 | 145 | 3 dòng: thống nhất “kỉ niệm” |

Không đổi tên/xóa tệp. Nhãn, route/menu và giới hạn kỉ niệm riêng tư 10 tệp/20 MB, duyệt sự kiện chung, sổ gia phả và xác nhận đổi email được rà theo mã nguồn hiện có.
## Test đã thêm
Không thêm test; đây là thay đổi tài liệu.
## Lệnh đã chạy thật và kết quả
- `python` (kiểm tra nội tuyến): PASS — 10 tệp; 0 nhãn đậm thiếu trong vi.json; 0 liên kết/mục neo hỏng; 0 cách viết cũ “kỷ niệm”; chỉ sửa docs/huong-dan.
- `rg -n 'database|layout|token|API|kỷ niệm|Kỷ niệm' docs/huong-dan/`: PASS — không có kết quả.
- `git diff --check`: PASS — không có lỗi khoảng trắng.
- Không chạy npm/test/build/trình duyệt; không cần cho sửa tài liệu này.
## Chưa làm, chưa kiểm được
Chưa kiểm tra trực quan trên trình duyệt; việc đối chiếu dùng i18n, route, menu và mã giao diện. Câu chưa thể xác nhận trực quan: “Trên máy tính, bạn đưa chuột lên biểu tượng để đọc tên nút.”
## Thấy cần sửa nhưng ngoài phạm vi (không sửa)
Không thấy.