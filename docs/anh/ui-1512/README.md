# Ảnh chụp UI/UX ngày 15/12/2026 (`d1512-ui`)

Chụp bằng `Frontend/dev/chat-shots.sh` trên `dev/chat-preview.html` và `Frontend/dev/tree-shots.sh` trên `dev/tree-preview.html` (Chrome headless, `--force-prefers-reduced-motion`, 390×844 và 1280×800).

- `truoc/chat/` (14 ảnh): trạng thái khung chat trước khi sửa.
- `sau/chat/` (16 ảnh): sau khi tối ưu khung chat, bổ sung thêm `390_error.png` và `1280_error.png` (trạng thái lỗi/mất mạng kèm nút Thử lại).
- `truoc/cay/` (15 ảnh): trạng thái cây gia phả trước khi sửa.
- `sau/cay/` (19 ảnh): sau khi tối ưu cây gia phả (15 ảnh chuẩn khớp 100% ngưỡng so sánh với `truoc/cay/`, 14/15 trùng 0,000%, `1280_modern_duong-quan-he` khác 0,219% do dải đường quan hệ dùng biến `--t-*`), bổ sung thêm 4 ảnh trạng thái trống và đang tải (`390_traditional_empty.png`, `1280_traditional_empty.png`, `390_traditional_loading.png`, `1280_traditional_loading.png`).
