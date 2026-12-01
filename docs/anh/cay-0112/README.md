# Ảnh mẫu cây ngày 01/12/2026

Bộ ảnh dùng 14 người giả lập trong `Frontend/dev/tree-preview.html`. Có 6 ảnh 390×844 và 9 ảnh 1280×800, gồm chủ đề truyền thống, hiện đại và tối, thẻ ngang/dọc, chế độ Chi tiết/Tổng quan và ba trạng thái tương tác trên máy tính. Thanh công cụ mới xuất hiện trong các ảnh. Dải nhãn “Đời N” mặc định ẩn. Dữ liệu xem thử vẫn mở theo chế độ “3 đời quanh tôi”.

## Cây mở ở 390 px

- Trước khi sửa, mức zoom tối thiểu 30% làm cây ngang vượt vùng vẽ 57 px bên trái và 59 px bên phải. CSS cho phép tên tối đa hai dòng, làm 10 tên trong mẫu bị ngắt dòng.
- Sau khi sửa, cơ chế vừa khít chọn khoảng 20,6% cho cây ngang và 22,3% cho cây dọc. Vùng vẽ rộng 358 px, các thẻ cách mép trái 17 px và mép phải 15 px. Mở mọi nhánh với `?expand=1` cũng cho đủ hai mép thẻ.
- Tên Chi tiết hiện một dòng. Khi thu xa, dấu ba chấm nằm đầu dòng để giữ phần tên gọi ở cuối. Tooltip và nội dung cho trình đọc màn hình giữ họ tên đầy đủ. Với cây quá rộng ở mức 12%, khung mở căn vào thẻ gốc để người xem có điểm bắt đầu.
- Chạy lại `node tests/fixtures/treeSceneUpdate.js` vì đổi phép biến đổi của khung nhìn ban đầu. Bảy mẫu giữ nguyên tất cả mã băm tọa độ và đường nối. Tệp ảnh chuẩn được giữ nguyên, vì lần chạy chỉ sắp lại trường và bỏ các trường đếm trước đây.

## Đối chiếu ảnh

| Bộ trước | Cặp cùng tên và kích thước | Tỷ lệ điểm ảnh khác |
| --- | ---: | ---: |
| [A1 sau](../cay-A1/sau) | 15/15 | 3,846%–13,606% |
| [A3](../cay-A3/mau) | 15/15 | 3,904%–8,488% |

Cả hai lượt so vượt ngưỡng 1% của script. Hai bộ cũ ở 390 px là ảnh cắt từ cửa sổ rộng hơn. Bộ 01/12 đặt đúng vùng nhìn 390×844 trước khi tải trang. Đối chiếu được thực hiện trong Chrome headless. [Hai ảnh menu 390×844](../menu/0112) lấy từ trang xem thử layout.

## Đo hiệu năng

`tree-perf.mjs` chạy với cây 500 và 2.000 người trên Chrome headless, ở 1280×800. Các lần đo cho cùng số thẻ và phần tử trong canvas. Số thời gian là kết quả của một lượt trước và một lượt sau cho mỗi cỡ.

| Số người | Thẻ / phần tử canvas trước → sau | p95 khung kéo thẻ (ms) | p95 khung kéo nền (ms) |
| --- | --- | --- | --- |
| 500 | 98 / 1.727 → 98 / 1.727 | 16,8 → 16,8 | 16,7 → 16,8 |
| 2.000 | 101 / 1.807 → 101 / 1.807 | 16,8 → 16,8 | 16,8 → 16,7 |

## Chụp lại

Chạy Vite ở cổng 5199, rồi chạy các lệnh sau từ `Frontend`. Script ảnh dùng Node.js 22 trở lên và Chrome. Có thể truyền đường dẫn Chrome làm đối số thứ hai.

```bash
bash dev/tree-shots.sh ../docs/anh/cay-0112
node dev/tree-shots-compare.mjs ../docs/anh/cay-A1/sau ../docs/anh/cay-0112 diffs-a1
node dev/tree-shots-compare.mjs ../docs/anh/cay-A3/mau ../docs/anh/cay-0112 diffs-a3
bash dev/tree-shots.sh ../docs/anh/menu/0112 "C:/Program Files/Google/Chrome/Application/chrome.exe" menu
```
