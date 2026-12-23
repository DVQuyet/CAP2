# Hướng dẫn chung cho lượt soi giao diện CAP2 (23/12)

Mục tiêu của cả đợt: tìm mọi lỗi giao diện (phần tử che nhau, lồng nhau sai, tràn, cắt chữ, lệch, vỡ bố cục, kiểu chưa áp, lỗi console/API)
rồi lập KẾ HOẠCH sửa. Đợt này KHÔNG sửa mã nguồn.

## Môi trường (đã bật sẵn, KHÔNG tắt, KHÔNG bật lại, KHÔNG seed lại)
- Worktree: C:\Users\QuyetDinhViet-CloudD\CAP2-wt\d2312-quet (đọc CLAUDE.md ở gốc để biết quy ước).
- Frontend Vite: http://localhost:5180 ; Backend: http://localhost:3100 (DB thử cap2_test, 1 dòng họ 5 người) ; LLM giả :4010.
- Tài khoản thử: e2e/accounts.json ; hàm tiện ích: e2e/tests/helpers.mjs ; ví dụ đăng nhập: e2e/scan/scan.spec.mjs.
- Playwright: chạy từ thư mục e2e, ví dụ `cd e2e && npx playwright test --config scan/playwright.scan.config.mjs` với
  `SCAN_MATCH=<tên file spec của bạn>` (config không tự bật máy chủ). Hoặc viết script node dùng `import { chromium } from "@playwright/test"`.

## Dữ liệu đã có
- e2e/scan/out/<cỡ>/<vai>/ket-qua.json và ảnh `<trang>.png` (cả trang) + `<trang>__cuoi.png` (khung nhìn khi cuộn tới đáy).
  Cỡ: m360 (360x640), m390 (390x844), t768 (768x1024), l1024 (1024x768), d1280 (1280x800), w1920 (1920x1080). Vai: guest, member, manager, admin.
- ket-qua.json: mỗi trang có top{overflowX, offscreen, covered, nestedInteractive, clippedText, smallTargets, fixedOverlap, nestedScroll,
  brokenImages, duplicateIds, emptyButtons}, bottom{covered, fixedOverlap}, log{console, pageErrors, badRequests}. Bộ dò ở e2e/scan/detect.js.
- `cd e2e/scan && node detail.mjs [loại1,loại2] [số dòng]` in bảng gộp mọi cỡ/vai; `node summarize.mjs` in bảng đếm.

## Lưu ý để khỏi báo nhầm
- Ảnh chụp cả trang: nền ghim (position: fixed) chỉ hiện ở 1 khung nhìn đầu, phần dưới thành nền kem; nút nổi (Menu, AI) nằm giữa ảnh.
  Đó là do cách chụp, không phải lỗi. Muốn chắc thì xem ảnh `__cuoi` hoặc tự chụp khung nhìn.
- `clippedText` trên span.material-symbols-outlined (icon) đa số là báo nhầm. Sidebar ở mobile nằm ngoài màn hình là chủ ý (ngăn kéo).
- Bộ dò chỉ là gợi ý. Lỗi thật phải thấy được trên ảnh hoặc tái hiện được.

## Việc phải làm trong phạm vi được giao
1. XEM TẬN MẮT ảnh m390 và d1280 của mọi trang trong phạm vi (cả ảnh `__cuoi` nếu có). Với m360, t768, l1024, w1920: đọc kết quả bộ dò
   và xem ảnh t768 + l1024 của mọi trang (hai cỡ này hay vỡ bố cục), m360/w1920 xem khi bộ dò hoặc ảnh cỡ gần đó gợi ý có vấn đề.
2. Tự viết Playwright mở các TRẠNG THÁI TƯƠNG TÁC mà ảnh tĩnh không có: menu/ngăn kéo mobile, menu thả, thông báo, hộp thoại thêm/sửa,
   tab, bộ lọc, trạng thái lỗi của form (bấm gửi khi để trống), bàn phím focus... ở ít nhất 390x844 và 1280x800 (thêm 768x1024 nếu nghi ngờ).
   Chụp ảnh khung nhìn, chạy detectLayoutIssues của e2e/scan/detect.js khi hữu ích. KHÔNG bấm xóa, KHÔNG gửi form ghi dữ liệu
   (mở hộp thoại rồi đóng lại là đủ) vì các agent khác đang dùng chung DB thử.
3. Với mỗi lỗi nghi là thật: tìm nguyên nhân trong mã (Frontend/src/..., CSS), ghi file:dòng.
4. Chỉ được tạo file trong e2e/scan/ (script đặt ở e2e/scan/tuong-tac/<phạm-vi>/, ảnh ở e2e/scan/out-tuong-tac/<phạm-vi>/).
   KHÔNG sửa mã nguồn, KHÔNG commit, KHÔNG push, KHÔNG in nội dung .env/.env.local, KHÔNG gọi dịch vụ ngoài.

## Báo cáo trả về (tiếng Việt, gọn, không kể lể quá trình)
Mỗi lỗi một mục, sắp theo mức nặng → nhẹ:
- Mức: NẶNG (không dùng được/che mất chức năng/lỗi dữ liệu) | VỪA (xấu rõ, khó dùng) | NHẸ (thẩm mỹ, vùng chạm nhỏ, a11y)
- Trang + cỡ màn hình + vai ; mô tả đúng điều nhìn thấy ; ảnh bằng chứng (đường dẫn) ; nguyên nhân (file:dòng) nếu tìm được,
  ghi rõ "chưa xác định nguyên nhân" nếu không ; hướng sửa 1 câu.
- Tách riêng mục "Báo động giả của bộ dò" (1 dòng mỗi loại) và mục "Chưa kiểm được" (cái gì, vì sao).
Không phóng đại: cái gì chỉ suy đoán, chưa thấy trên ảnh, phải ghi là suy đoán.
