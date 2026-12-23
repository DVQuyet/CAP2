# Hướng dẫn chung cho các agent SỬA giao diện CAP2 (Đợt 3–4, 23/12)

Đợt quét đã xong; kế hoạch ở `docs/KE_HOACH_SUA_GIAO_DIEN.md` (có trong worktree của bạn). Đợt 1, Đợt 2 và việc thống nhất màu
sidebar/thanh trên (`--chrome-*` trong `styles/tokens.css`, `layouts/PortalChrome.css`) đã làm và đã commit. Bạn làm phần được giao.

## Worktree và cổng
- Mỗi agent có MỘT worktree riêng ở `C:\Users\QuyetDinhViet-CloudD\CAP2-wt\<tên>` trên nhánh `d2312-<tên>`. Chỉ làm trong worktree
  của mình. Có 5 agent khác sửa song song ở worktree khác; sau đó các nhánh được gộp lại.
- Để giảm xung đột khi gộp: chỉ sửa file trong PHẠM VI được giao. Trong file dùng chung (`app/App.css`, `i18n/locales/vi.json`,
  `en.json`, `styles/tokens.css`) chỉ sửa đúng khối liên quan, không định dạng lại, không sắp xếp lại; key i18n mới đặt cạnh nhóm
  liên quan. KHÔNG sửa khai báo `z-index` (đã có agent lo thang lớp chung).
- Máy chủ thử của riêng bạn (cổng ghi trong đề bài: BE = backend, FE = Vite). LLM giả dùng chung đã chạy sẵn ở :4010, không tắt.
  Bật (chạy nền), ví dụ với BE=3101, FE=5181:
  - `cd Backend && PORT=3101 FRONTEND_URL=http://localhost:5181 DISABLE_BACKGROUND_JOBS=true JWT_SECRET=e2e-local-secret GROQ_API_KEY=e2e-fake-key GROQ_BASE_URL=http://127.0.0.1:4010 GROQ_MODEL=fake-model GROQ_FALLBACK_MODELS=fake-model node server.js`
  - `cd Frontend && VITE_API_BASE_URL=http://localhost:3101 npx vite --port 5181 --strictPort`
  Backend đọc `Backend/.env.local` (đã chép sẵn, trỏ DB thử `cap2_test`): KHÔNG in, KHÔNG sửa, KHÔNG commit file này.
  XONG VIỆC PHẢI TẮT hai máy chủ của mình.
- Tài khoản thử: `e2e/accounts.json` (admin, manager, member; 1 dòng họ 5 người). Backend giới hạn 20 lần đăng nhập/15 phút:
  đăng nhập một lần mỗi vai rồi lưu `storageState` dùng lại (để file phiên trong thư mục tạm, xóa khi xong, không commit).
- DB thử dùng chung với 2 agent khác: KHÔNG xóa/sửa dữ liệu seed. Cần dữ liệu nhiều (cây 48 người, danh sách dài) thì giả ở tầng
  trình duyệt bằng `page.route` như các script mẫu trong `e2e/scan/tuong-tac/`. Tạo bản ghi thử thì tự xóa.
- Playwright: `cd e2e && node <script>.mjs` với `import { chromium } from "@playwright/test"`. Bộ dò bố cục: `e2e/scan/detect.js`.
  Ảnh TRƯỚC khi sửa (để so): `C:\Users\QuyetDinhViet-CloudD\CAP2-wt\d2312-quet\e2e\scan\out\<cỡ>\<vai>\` và
  `...\d2312-quet\e2e\scan\out-tuong-tac\<phạm vi>\` (chỉ đọc). Ảnh SAU của bạn để ở `e2e/scan/out-tuong-tac/sau-<tên>/` trong
  worktree của bạn (thư mục này đã bị git bỏ qua).

## Quy tắc mã (trích CLAUDE.md, đọc bản đầy đủ ở gốc worktree)
- File mới ≤ 400 dòng, hàm ≤ 80 dòng. KHÔNG làm file cũ dài thêm (file đã > 400 dòng chỉ được bằng hoặc ngắn đi; cần thêm thì tách).
- Không thêm mã màu hex ngoài `styles/tokens.css`; dùng `--color-*`, lớp ngữ nghĩa (`--surface`, `--text`, `--accent`…), `--chrome-*`.
- Chuỗi giao diện qua i18n, `vi.json` và `en.json` cùng key. Không console.log. Feature không import từ feature khác.
- Cây gia phả: kiểu thẻ chỉ sửa ở `features/tree/styles/TreeCard.css`, `TreeCardExtras.css`, `TreeLines.css`; tính toán vẽ là hàm
  thuần ở `features/tree/model/`; đổi cách vẽ thì chạy lại `tests/fixtures/treeSceneUpdate.js` và ghi lý do.
- Không sửa `.env`, không chạy gì với DB thật, không thêm hạ tầng, không dịch vụ trả phí, không gọi dịch vụ ngoài.

## Cách làm
1. Tái hiện lỗi trên trình duyệt (ảnh trước), sửa, chụp lại ở ít nhất 390x844 và 1280x800 (thêm 768x1024, 1024x768 khi liên quan),
   tự xem ảnh sau để chắc lỗi hết và không sinh lỗi mới. Không báo "đã sửa" cho thứ chưa nhìn thấy trên ảnh.
2. Trước khi xong chạy: `cd Frontend && npm run lint && npm test && npm run check:css && npm run build`,
   `node Backend/scripts/check-file-size.js`; nếu sửa Backend: `cd Backend && npm test` (và bộ chatbot trong CLAUDE.md nếu đụng chatbot).
3. COMMIT trên nhánh của mình (được phép, KHÔNG push): commit nhỏ theo từng nhóm lỗi, tiếng Việt, dạng `fix(phạm vi): ...`;
   di chuyển file và đổi hành vi không chung một commit; kết thúc thông điệp bằng dòng
   `Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>`.

## Báo cáo trả về (tiếng Việt, gọn)
- Bảng: mục kế hoạch | đã làm gì | file | bằng chứng (đường dẫn ảnh sau, số đo) | trạng thái (xong / một phần / chưa).
- Danh sách commit (hash + tiêu đề). Kết quả từng lệnh kiểm tra (số test đạt, lint, build).
- Việc chưa làm hoặc phát hiện mới ngoài phạm vi (ghi rõ file:dòng), và điều gì CHƯA kiểm được.
- Xác nhận đã tắt máy chủ và xóa file phiên.
