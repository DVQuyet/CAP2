# Đề xuất: nâng ngưỡng bộ đo có dấu 322 → 362

Lượt tự động 10/12/2026 thêm 40 câu đo (19 ở `casesL15a.js`, 17 ở `casesL15b.js`, 4 ở `casesDialect.js`);
bộ accent đạt 362/362. Công cụ từ xa không được ghi vào `.github/` nên chưa sửa CI. Nếu đồng ý, sửa tay hai chỗ
(nâng, không hạ):

- `.github/workflows/ci.yml`: `node scripts/chatbot-e2e-check.js --suite accent --min 322` → `--min 362`
- `CLAUDE.md` (mục "Kiểm tra trước khi xong"): `--suite accent --min 322` → `--min 362`

CLAUDE.md để nguyên 322 cho khớp với CI tới khi sửa cả hai.

Thêm (việc 11): bộ chính có 23 lượt hội thoại đạt 23/23 → có thể nâng `--min-conversation 20` lên 23 ở cùng hai chỗ.
