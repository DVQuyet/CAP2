import test from "node:test";
import assert from "node:assert/strict";

import { accountName, accountMatchesSearch } from "../src/features/admin/utils/accountSearch.js";

const t = (key) => key;

test("accountName ưu tiên display_name, rồi họ tên, rồi email, rồi tên mặc định", () => {
  assert.equal(accountName({ display_name: "An" }, t), "An");
  assert.equal(accountName({ surname: "Nguyễn", middle_name: "Văn", first_name: "A" }, t), "Nguyễn Văn A");
  assert.equal(accountName({ email: "a@x.vn" }, t), "a@x.vn");
  assert.equal(accountName({}, t), "admin.accounts.messages.defaultAccountName");
});

test("tìm kiếm không lỗi với tài khoản không tên lẫn không email", () => {
  const blank = { id: 1 };
  assert.doesNotThrow(() => accountMatchesSearch(blank, "abc", t));
  assert.equal(accountMatchesSearch(blank, "abc", t), false);
  assert.equal(accountMatchesSearch(blank, "", t), true);
  // khớp theo tên mặc định đã dịch
  assert.equal(accountMatchesSearch(blank, "defaultaccountname", t), true);
});

test("tìm kiếm khớp theo email và tên dòng họ", () => {
  const a = { email: "Tran@X.vn", clan_name: "Họ Trần" };
  assert.equal(accountMatchesSearch(a, "tran@x", t), true);
  assert.equal(accountMatchesSearch(a, "họ trần", t), true);
  assert.equal(accountMatchesSearch(a, "lê", t), false);
});
