import test from "node:test";
import assert from "node:assert/strict";
import { mergeAuditErrors, peopleWithoutAccount } from "../src/features/tree/utils/treeValidation.js";
import { titleOverlapsCards } from "../src/features/tree/model/mobileViewport.js";

test("số lỗi của trang và hộp kiểm tra: gộp lỗi hồ sơ, vấn đề máy chủ và người lệch đời", () => {
  const local = new Map([[1, ["Thiếu tên"]]]);
  const audit = {
    issues: [
      { severity: "warning", person_ids: [1, 2], message: "Tuổi bất thường" },
      { severity: "warning", person_ids: [2], message: "Tuổi bất thường" },
      { severity: "notice", person_ids: [3], message: "Thiếu ngày giỗ" },
      { severity: "error", confirmed: true, person_ids: [4], message: "Đã xác nhận" },
    ],
    generation_changes: [{ person_id: 5, from: 5, to: 3 }],
  };
  const merged = mergeAuditErrors(local, audit, ({ from, to }) => `${from}->${to}`);
  assert.deepEqual([...merged], [[1, ["Thiếu tên", "Tuổi bất thường"]], [2, ["Tuổi bất thường"]], [5, ["5->3"]]]);
  assert.deepEqual([...local], [[1, ["Thiếu tên"]]], "không được sửa lỗi hồ sơ gốc");
  assert.equal(mergeAuditErrors(local, null, String).size, 1);
});

test("người còn sống chưa có tài khoản được liệt kê riêng, không tính là lỗi", () => {
  const people = [{ id: 1, is_living: 1 }, { id: 2, is_living: 0 }, { id: 3, is_living: 1, account_id: 9 }];
  assert.deepEqual(peopleWithoutAccount(people).map((person) => person.id), [1]);
});

test("điện thoại: ẩn tiêu đề cây khi hàng thẻ đầu tiên trôi lên dưới nó", () => {
  assert.equal(titleOverlapsCards({ positionY: 100, scale: 0.46 }, 80, 118), false);
  assert.equal(titleOverlapsCards({ positionY: -200, scale: 1 }, 80, 118), true);
});
