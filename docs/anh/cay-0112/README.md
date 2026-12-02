# Ảnh mẫu cây ngày 01/12/2026

Bộ ảnh dùng 14 người giả lập trong `Frontend/dev/tree-preview.html`. Có 6 ảnh 390×844 và 9 ảnh 1280×800, gồm chủ đề truyền thống, hiện đại và tối, thẻ ngang/dọc, chế độ Chi tiết/Tổng quan và ba trạng thái tương tác trên máy tính. Thanh công cụ mới xuất hiện trong các ảnh. Dải nhãn “Đời N” mặc định ẩn. Dữ liệu xem thử vẫn mở theo chế độ “3 đời quanh tôi”.

## Cây mở ở 390 px

- Bản ảnh đầu ép toàn cây ngang vào vùng vẽ 358 px ở 20,6%. Tên bị cắt giữa từ và tiêu đề dòng họ khuất ở mép trái.
- Khung mở ưu tiên chữ 11 px. Sàn thu phóng tính từ cỡ chữ đã chọn và hệ số bù chữ tối đa. Nếu cả cây vẫn vừa, khung mở bao toàn cây. Với cây rộng hơn, khung mở căn vào người xem hoặc thẻ đời trên cùng, còn nút “Vừa khít” vẫn đưa về toàn cây.
- Mẫu Chi tiết mở ở 46,2%. Tên “Đức” và “Thu” hiện nguyên từ ở cỡ 11 px. Dòng năm sinh và đời ẩn khi chữ nhỏ hơn 11 px ở kích thước hiển thị. Tooltip giữ họ tên và thông tin thẻ.
- Thẻ trọng tâm nằm cao hơn, và khung mở dịch nhẹ khi thẻ hàng xóm vừa chạm mép trái. Vùng vẽ có lề hai bên và dừng phía trên cụm zoom ngang. Các nút zoom có vùng chạm 44 px. Kéo ngang để xem phần nhánh ngoài khung.
- Tiêu đề “HỌ NGUYỄN” nằm dưới thanh tìm kiếm, cố định trong khung điện thoại khi kéo cây. Vị trí kéo tay của tiêu đề trên máy tính vẫn dùng thiết lập đã lưu.
- Chạy lại `node tests/fixtures/treeSceneUpdate.js` vì thay đổi khung nhìn ban đầu. Bảy mẫu giữ nguyên mã băm tọa độ thẻ và đường nối. Giữ tệp chuẩn cũ vì script chỉ sắp lại trường và bỏ các trường đếm trước đây.

## Đối chiếu ảnh

Đợt sửa sau QA chụp lại 15 ảnh. Sáu ảnh điện thoại khác 2,746%–4,808% so với bản trước. Bảy ảnh 1280×800 trùng sau đối chiếu với bộ trong repo. Hai ảnh Tổng quan còn lại dịch dọc 24 px và trùng với một lượt chụp trước đó. Giữ các ảnh 1280 trong repo để tránh thay ảnh theo dao động lúc chụp.

### So với bộ A1 và A3 ở đợt trước

| Bộ trước | Cặp cùng tên và kích thước | Tỷ lệ điểm ảnh khác |
| --- | ---: | ---: |
| [A1 sau](../cay-A1/sau) | 15/15 | 3,846%–13,606% |
| [A3](../cay-A3/mau) | 15/15 | 3,963%–9,180% |

Cả hai lượt so vượt ngưỡng 1%. Hai bộ cũ ở 390 px là ảnh cắt từ cửa sổ rộng hơn. Bộ 01/12 đặt đúng vùng nhìn 390×844 trước khi tải trang. Lượt sửa ưu tiên đọc tên thay sáu ảnh 390 px. Chụp lại chín ảnh máy tính để đối chiếu. Bảy ảnh trùng với ít nhất một lượt chụp trước. Hai ảnh Chi tiết còn lại dịch dọc 24 px, vùng thẻ và đường nối khác 0,000% sau khi căn lại. Các file ảnh máy tính được giữ nguyên. [Hai ảnh menu 390×844](../menu/0112) lấy từ trang xem thử layout.

## Đo hiệu năng

`tree-perf.mjs` chạy với cây 500 và 2.000 người trên Chrome headless, ở 1280×800, trong đợt sửa đầu. Các lần đo cho cùng số thẻ và phần tử trong canvas. Số thời gian là kết quả của một lượt trước và một lượt sau cho mỗi cỡ.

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
