# Việc 31 — Giao diện: câu báo hết giới hạn gói dịch tên gói theo ngôn ngữ
Kết quả: XONG

Cần người chạy migrate: không

## Đã sửa
| File | Số dòng trước | Số dòng sau | Sửa gì |
|---|---:|---:|---|
| Frontend/src/shared/utils/planCode.js | 0 | 10 | Di chuyển nguyên hàm `getPlanCodeKey`. |
| Frontend/src/features/billing-payment/model/billingPlans.js | 105 | 96 | Xuất lại hàm từ shared với tên cũ. |
| Frontend/src/shared/utils/planName.js | 19 | 19 | Dùng `getPlanCodeKey`, giữ cách xử lý khóa rỗng và `FAMILY_PLUS`. |
| Frontend/src/shared/utils/apiErrorCodes.js | 31 | 36 | Khi thiếu mã, nhận diện tên DB “Miễn phí” là `FREE` cho cả hai lỗi. |
| Frontend/tests/apiErrorCodesPlan.test.js | 0 | 49 | Thêm 5 ca kiểm tra. |
| docs/tu-dong/cx-td/31-bao-cao.md | 0 | 42 | Ghi kết quả. |

ĐÃ CÓ SẴN phần dịch khi có mã gói. Cả hai lỗi dùng `localizedPlanName` để tra `billingPayment.planCatalog.<mã>.name`, giữ `plan_name` nếu thiếu bản dịch. Không đổi locale hay mã lỗi khác.

Đã đọc `Backend/src/modules/billing/billing.repository.js` và `billing.service.js`. Cả hai lỗi trả `billing` có **cả `plan_code` và `plan_name`**, cùng `person_limit`, `current_people`, `account_limit`, `current_accounts`.

## Test đã thêm
`Frontend/tests/apiErrorCodesPlan.test.js` dùng danh mục thật từ `vi.json`, `en.json` và mẫu gói, số lượng từ `Frontend/tests/planName.test.js`.
- Đã thấy đỏ trước khi sửa ở hai ca “giới hạn người dịch Miễn phí khi chỉ có plan_name” và “giới hạn tài khoản dịch Miễn phí khi chỉ có plan_name”. Cả hai nhận “Miễn phí” thay vì “Free”.
- Ba ca xanh từ đầu gồm “ưu tiên plan_code khi có mã gói”, “gói lạ giữ nguyên plan_name” và “thiếu person_limit dùng personLimitPlain”.

## Lệnh đã chạy thật và kết quả
Các lệnh dưới chạy trong `Frontend/`, mỗi file test chạy riêng.
- `node --test --test-isolation=none tests/apiErrorCodesPlan.test.js` — trước sửa `ℹ pass 3`, `ℹ fail 2` → sau sửa `ℹ pass 5`, `ℹ fail 0`.
- `node --test --test-isolation=none tests/apiServiceI18n.test.js` — `ℹ pass 3`, `ℹ fail 0`.
- `grep -rl "billingPlans" tests | head` — không chạy được, `CreateFileMapping`, `Win32 error 5`.
- `rg -l "billingPlans" tests | Select-Object -First 10` — chỉ có `tests/billingPayment.test.js`.
- `node --test --test-isolation=none tests/billingPayment.test.js` — `ℹ pass 10`, `ℹ fail 0`.
- `node --test --test-isolation=none tests/planName.test.js` — `ℹ pass 4`, `ℹ fail 0`.
- `node --test --test-isolation=none tests/friendlyError.test.js` — `ℹ pass 4`, `ℹ fail 0`.
- `node --test --test-isolation=none tests/fundProfileBillingLabels.test.js` — `ℹ pass 26`, `ℹ fail 0`.
- `node node_modules/eslint/bin/eslint.js src/shared/utils/planCode.js src/shared/utils/apiErrorCodes.js src/features/billing-payment/model/billingPlans.js tests/apiErrorCodesPlan.test.js` — mã thoát 0, không có cảnh báo.
- `node node_modules/eslint/bin/eslint.js src/shared/utils/planName.js` — mã thoát 0, không có cảnh báo.

## Chưa làm, chưa kiểm được
Theo giới hạn sandbox, chưa chạy lint và test toàn dự án, build, Playwright hay trình duyệt.

## Thấy cần sửa nhưng ngoài phạm vi (không sửa)
Không phát hiện thêm.
