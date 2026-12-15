# Đề xuất: nâng ngưỡng bộ đo có dấu 322 → 422

Hai lượt tự động (10/12 và 11/12/2026) thêm câu đo; bộ accent đạt 391/391; sau lượt chiều 11/12 đạt 422/422. Công cụ từ xa không được ghi vào
`.github/` nên chưa sửa CI. Nếu đồng ý, sửa tay hai chỗ (nâng, không hạ):

- `.github/workflows/ci.yml`: `node scripts/chatbot-e2e-check.js --suite accent --min 322` → `--min 422`
- `CLAUDE.md` (mục "Kiểm tra trước khi xong"): `--suite accent --min 322` → `--min 422`

CLAUDE.md để nguyên 322 cho khớp với CI tới khi sửa cả hai.

Bộ chính có 23 lượt hội thoại đạt 23/23 → có thể nâng `--min-conversation 20` lên 23 ở cùng hai chỗ.
