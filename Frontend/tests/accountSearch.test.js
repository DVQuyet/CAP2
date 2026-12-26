import test from "node:test";
import assert from "node:assert/strict";

import { accountName, accountMatchesSearch } from "../src/features/admin/utils/accountSearch.js";
import { filterAccounts, filterClanCards } from "../src/features/admin/model/memberAccounts.js";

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

test("gõ không dấu vẫn ra tài khoản và dòng họ có dấu, kể cả chữ đ", () => {
  const dinh = { display_name: "Đinh Viết Hòa", email: "hoa@x.vn", clan_name: "Họ Nguyễn" };
  assert.equal(accountMatchesSearch(dinh, "dinh", t), true);
  assert.equal(accountMatchesSearch(dinh, "DINH VIET", t), true);
  assert.equal(accountMatchesSearch(dinh, "nguyen", t), true);
  assert.equal(accountMatchesSearch(dinh, "  Đinh viết  ", t), true);
  assert.equal(accountMatchesSearch(dinh, "tran", t), false);
  assert.equal(accountMatchesSearch(dinh, "   ", t), true);
});

test("lọc tài khoản theo từ khóa không dấu giữ nguyên thứ tự và bộ lọc vai trò", () => {
  const accounts = [
    { account_id: 1, role_id: 3, clan_id: 5, display_name: "Đinh An" },
    { account_id: 2, role_id: 3, clan_id: 5, display_name: "Trần Bình" },
    { account_id: 3, role_id: 2, clan_id: 6, surname: "Đinh", first_name: "Cường", clan_name: "Họ Đinh" },
  ];
  assert.deepEqual(filterAccounts(accounts, "dinh", "all", "all", t), [accounts[0], accounts[2]]);
  assert.deepEqual(filterAccounts(accounts, "dinh", "2", "all", t), [accounts[2]]);
  assert.deepEqual(filterAccounts(accounts, "", "all", "all", t), accounts);
});

test("lọc thẻ dòng họ: không dấu ra có dấu, số thành viên vẫn so như cũ, từ khóa rỗng trả nguyên danh sách", () => {
  const cards = [
    { id: 1, clan_name: "Họ Nguyễn", member_count: 12 },
    { id: 2, clan_name: "Họ Đinh", member_count: 7 },
    { id: 3, clan_name: null, member_count: 0 },
  ];
  assert.deepEqual(filterClanCards(cards, "nguyen"), [cards[0]]);
  assert.deepEqual(filterClanCards(cards, "ho dinh"), [cards[1]]);
  assert.deepEqual(filterClanCards(cards, "Họ"), cards.slice(0, 2));
  assert.deepEqual(filterClanCards(cards, "12"), [cards[0]]);
  assert.equal(filterClanCards(cards, "   "), cards);
});
