# CAP2 – Gia Phả Việt

Kế hoạch và thứ tự làm: `docs/KE_HOACH_TONG_THE.md`. Việc còn mở: `docs/VIEC_CHUA_LAM.md`.
Quyền theo vai trò và bảng đường dẫn giao diện xem tại `docs/PHAN_QUYEN.md`.

## Trọng tâm
Cây gia phả, xuất ảnh, AI hỏi quan hệ. Giao diện trước, tính năng sau.
Module khác (fund, time-capsule, posts, billing, voice) chỉ sửa lỗi.
Không dùng dịch vụ trả phí.

## Kiến trúc
- Backend: route -> controller -> service -> repository. Controller không có SQL.
  Service không đụng req/res. core/ là hàm thuần.
- Frontend: features/<tên>/{pages,components,hooks,model,api.js}.
  Feature không import từ feature khác.
- Một máy chủ, một tiến trình, một DB. Cache và Groq đi qua Backend/src/platform/* (cache.js: vùng + giới hạn + TTL;
  ai.js: điểm gọi Groq duy nhất). Mã mới không khai báo `new Map()` cache cấp module và không require groqClient trực tiếp.
  Realtime và lưu file chưa có platform/*; làm ở các bước sau của kế hoạch (E7.6).
- Không thêm Redis, hàng đợi, dịch vụ lưu trữ hay thành phần hạ tầng mới.

## Tiếng Việt trong chatbot
- Không bỏ dấu trước khi phân tích câu. Dùng chatbot/text/vietnameseText (toNFC, ba mức so khớp), text/lexicon,
  text/repair (sửa sai thanh, sót dấu), text/nameMatch (chấm tên theo dấu), text/pattern (mẫu câu viết có dấu).
  Không thêm chỗ bỏ dấu mới (CI: scripts/check-accent-strip.js, chỗ cũ chỉ được giảm).
  Parser quan hệ gọi qua relationshipParsing.js (text/relationshipParser; parser cũ bỏ dấu đã xóa ở L14).
- Từ mới thêm vào text/lexicon bằng chữ có dấu; không viết tay dạng không dấu (bảng không dấu và bảng mơ hồ tự sinh).
- Câu không dấu mà nhiều cách hiểu thì hỏi lại, không đoán.
- LLM chỉ lập kế hoạch hoặc trả lời kiến thức phong tục; quan hệ họ hàng do graph trả lời.
- Trợ lý chỉ trả lời bằng dữ liệu đọc từ database của đúng dòng họ, và không vượt quyền người hỏi: thành viên thường
  không thấy quan hệ nhạy cảm, không nhận SĐT/email/địa chỉ của người khác. Parser mới phải đi qua các handler sẵn có.

## Cây gia phả
- Không gọi setState trong pointermove; kéo bằng ref + requestAnimationFrame.
- Thẻ đặt vị trí bằng transform; thẻ là React.memo, props phải ổn định.
- Tính toán vẽ cây (sắp xếp, dựng thẻ, đường nối) là hàm thuần ở Frontend/src/features/tree/model/; import kèm đuôi .js.
  Đổi cách vẽ thì chạy lại tests/fixtures/treeSceneUpdate.js và ghi lý do.
- Kiểu thẻ chỉ sửa ở Frontend/src/features/tree/styles/TreeCard.css và TreeCardExtras.css; đường nối ở TreeLines.css.
  Đổi kiểu qua biến --tc-* / --tl-*; màu lấy từ biến chủ đề --t-* và tokens.css, không thêm mã hex.
- Thẻ thường không mang nút: thao tác nằm trong TreeCardToolbar, chỉ render khi rê chuột, focus hoặc chọn.

## Quy ước
- File mới <= 400 dòng, hàm <= 80 dòng. Không làm file cũ dài thêm.
- Chuỗi giao diện qua i18n (vi.json và en.json cùng key).
- Route ghi dữ liệu phải có schema ở shared/validation/schemas.js.
- Di chuyển file và đổi hành vi không nằm chung một commit.
- Thông tin liên hệ của người trên cây (SĐT, email, địa chỉ) chỉ trả cho người có quyền:
  dùng genealogy/contactPrivacy.js khi thêm endpoint trả danh sách người cho thành viên thường.

## Cấm
- ALTER/CREATE TABLE trong src/. Đổi schema = thêm file ở database/migrations/.
- Thêm biến toàn cục giữ trạng thái người dùng.
- Thêm route trong server.js; gộp controller bằng spread.
- Chạy test hay script với DB thật; sửa .env.
- Hạ ngưỡng --min trong ci.yml.
- Trả error.message thô cho client; thêm console.log.
- Đưa dump có dữ liệu thật vào repo.

## Kiểm tra trước khi xong
- Backend: cd Backend && npm test && node scripts/chatbot-e2e-check.js --min 199 --min-conversation 20
  && node scripts/chatbot-e2e-check.js --suite accent --min 322 && node scripts/check-accent-strip.js
- Frontend: cd Frontend && npm run lint && npm test && npm run build
- Cả hai: npm test và npm run lint ở gốc repo.
- Đổi giao diện cây: chụp ảnh 390x844 và 1280x800 trên dev/tree-preview.html bằng Frontend/dev/tree-shots.sh, so với docs/anh/.
- Việc còn mở ghi vào docs/VIEC_CHUA_LAM.md.
