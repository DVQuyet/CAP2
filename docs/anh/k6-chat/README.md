# K6 – Chat AI kiểu cổ điển pha hiện đại

Ảnh chụp bằng `Frontend/dev/chat-shots.sh` trên `Frontend/dev/chat-preview.html` (dữ liệu giả, không backend),
Chrome headless, `--force-prefers-reduced-motion`. Ảnh 390 chụp trong iframe 390px rồi cắt về 390x844.

| Ảnh | Trạng thái |
|---|---|
| `*_full` | Cả hội thoại: thẻ quan hệ, chip hỏi lại, nút "Thêm vào lịch", hàng nút dưới tin |
| `*_answer` | Một câu trả lời quan hệ (thẻ trang sổ + đường quan hệ), 👍 đã chọn |
| `*_clarify` | Hỏi lại trùng tên: chip `ui-chip` có `hint` (năm sinh · đời), dạng `clarification.options` của L10 |
| `*_empty` | Màn chào với câu hỏi mẫu |
| `*_loading` | Khung chờ (`ui-skeleton`) khi đang trả lời |
| `*_select` | Chưa gắn người: chọn "Bạn là ai trong gia phả?" |
| `1280_full_en`, `390_answer_en` | Tiếng Anh |

Chụp lại: `cd Frontend && npx vite --port 5199 --strictPort`, rồi `bash dev/chat-shots.sh ../docs/anh/k6-chat`.
Chưa có ảnh "trước" (giao diện teal cũ); muốn so thì chạy cùng script ở commit trước K6.
