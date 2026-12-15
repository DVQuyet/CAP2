# Đề xuất: thứ tự anh chị em trên cây phụ thuộc thứ tự dữ liệu vào

File: `Frontend/src/features/tree/model/personOrder.js`, hàm `sortChildrenForFamily`.

## Lỗi (đã tái hiện bằng node, 11/12/2026)
Hàm so sánh không bắc cầu khi trong một gia đình có người thiếu ngày sinh: hai người có ngày sinh thì so theo ngày sinh,
còn lại so theo "con thứ". Ví dụ A (sinh 1900, con thứ 1), B (sinh 1890, con thứ 3), C (không có ngày sinh, con thứ 2):
B < A (ngày sinh), A < C (con thứ), C < B (con thứ) -> vòng tròn. Cùng ba người, đưa vào theo thứ tự khác nhau ra
CBA, ACB hoặc BAC.

## Cách sửa đề xuất (chưa áp dụng)
Quyết một lần cho cả danh sách thay vì từng cặp:
- mọi người đều có ngày sinh đủ chính xác -> xếp theo ngày sinh, trùng thì theo con thứ, id;
- ngược lại, mọi người đều có con thứ > 0 -> xếp theo con thứ, id;
- ngược lại -> người có ngày sinh trước (theo ngày sinh), rồi người còn lại theo con thứ, id.

## Vì sao chưa sửa
Đổi cách xếp sẽ đổi ảnh chuẩn `tests/fixtures/treeSceneSnapshot.json`. Ba mẫu random120/500/2000 đang đỏ trên Linux
(Node 22) kể cả ở commit tạo ảnh chuẩn 3c347a6, nên không thể tạo ảnh chuẩn mới một cách tin cậy ở đây.

## Cần bạn làm
1. Trên máy: `cd Frontend && node --test tests/treeScene.snapshot.test.js` và cho biết xanh hay đỏ.
2. Quyết thứ tự ưu tiên khi ngày sinh và "con thứ" mâu thuẫn (hiện ưu tiên ngày sinh; trợ lý AI lại ưu tiên "con thứ").
