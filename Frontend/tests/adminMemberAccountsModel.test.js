// Hàm thuần của trang quản lý tài khoản (admin): phân trang, gom theo dòng họ, lọc theo ô tìm và vai trò.
import test from "node:test";
import assert from "node:assert/strict";
import {
  ACCOUNTS_PER_PAGE, FOLDERS_PER_PAGE, emptyForm, filterAccounts, filterClanCards, getClanCards, getPagination,
  getSelectedClanName, isAdminAccount, paginateAccounts, paginateClanCards, roleLabel, statusLabel,
} from "../src/features/admin/model/memberAccounts.js";

const t = (key) => key;
const ids = (items) => items.map((item) => item.id);
const range = (count) => Array.from({ length: count }, (_, index) => ({ id: index + 1 }));

const clans = [
  { id: 1, clan_name: "Họ Nguyễn", province: "Đà Nẵng" },
  { id: 2, clan_name: "Họ Trần" },
  { id: 3, clan_name: "Họ Lê" },
];
const accounts = [
  { id: 1, role_id: 1, display_name: "Quản trị", email: "admin@giapha.vn", clan_id: 1 },
  { id: 2, role_id: "1", display_name: "Quản trị phụ", email: "phu@giapha.vn", clan_id: null },
  { id: 3, role_id: 2, display_name: "Nguyễn Văn An", email: "An.Nguyen@mail.vn", clan_id: 1, clan_name: "Họ Nguyễn" },
  { id: 4, role_id: 3, surname: "Nguyễn", middle_name: "Thị", first_name: "Bình", email: "binh@mail.vn", clan_id: "1", clan_name: "Họ Nguyễn" },
  { id: 5, role_id: "3", display_name: "Trần Cường", email: "cuong@mail.vn", clan_id: 2, clan_name: "Họ Trần" },
  { id: 6, role_id: 3, email: "khach@mail.vn", clan_id: null },
];
const filterIds = ({ search = "", role = "all", clan = "all" } = {}) =>
  ids(filterAccounts(accounts, search, role, clan, t));

test("biểu mẫu trống mặc định là thành viên đang hoạt động, chưa gắn dòng họ", () => {
  assert.deepEqual(emptyForm, {
    account_id: null, email: "", password: "", display_name: "", surname: "", middle_name: "", first_name: "",
    role_id: "3", status: "active", clan_id: "",
  });
});

test("nhãn vai trò nhận cả số lẫn chuỗi", () => {
  assert.deepEqual([1, "1"].map((id) => roleLabel(id, t)), ["admin.accounts.roles.admin", "admin.accounts.roles.admin"]);
  assert.deepEqual([2, "2"].map((id) => roleLabel(id, t)), ["admin.accounts.roles.manager", "admin.accounts.roles.manager"]);
  assert.equal(roleLabel(3, t), "admin.accounts.roles.member");
});

test("vai trò lạ hoặc thiếu được gọi là thành viên", () => {
  for (const id of [undefined, null, "", 99, "abc"]) assert.equal(roleLabel(id, t), "admin.accounts.roles.member");
});

test("nhãn trạng thái dùng khóa dịch chung cho ba trạng thái đã biết", () => {
  assert.equal(statusLabel("active", t), "common.active");
  assert.equal(statusLabel("pending", t), "common.pending");
  assert.equal(statusLabel("rejected", t), "common.rejected");
});

test("trạng thái lạ hiện nguyên chữ, trạng thái trống hiện N/A", () => {
  assert.equal(statusLabel("locked", t), "locked");
  for (const status of ["", null, undefined]) assert.equal(statusLabel(status, t), "N/A");
});

test("nhận ra tài khoản admin khi role_id là số 1 hoặc chuỗi \"1\"", () => {
  assert.equal(isAdminAccount({ role_id: 1 }), true);
  assert.equal(isAdminAccount({ role_id: "1" }), true);
});

test("vai trò khác hoặc thiếu role_id không phải admin", () => {
  for (const role_id of [2, "3", "10", null, undefined]) assert.equal(isAdminAccount({ role_id }), false);
});

test("không hiện phân trang khi danh sách rỗng hoặc vừa đủ một trang", () => {
  assert.equal(getPagination(1, 0, 10), null);
  assert.equal(getPagination(1, 1, 10), null);
  assert.equal(getPagination(1, 10, 10), null);
});

test("dư một mục là có thêm trang thứ hai", () => {
  assert.deepEqual(getPagination(1, 11, 10), { totalPages: 2, pages: [1, 2] });
});

test("ít hơn năm trang thì hiện đủ mọi trang dù đang ở trang nào", () => {
  for (const page of [1, 2, 3, 4]) assert.deepEqual(getPagination(page, 40, 10), { totalPages: 4, pages: [1, 2, 3, 4] });
});

test("cửa sổ năm trang đứng yên ở đầu danh sách", () => {
  for (const page of [1, 2, 3]) assert.deepEqual(getPagination(page, 100, 10), { totalPages: 10, pages: [1, 2, 3, 4, 5] });
});

test("cửa sổ năm trang lấy trang hiện tại làm giữa", () => {
  assert.deepEqual(getPagination(4, 100, 10).pages, [2, 3, 4, 5, 6]);
  assert.deepEqual(getPagination(6, 100, 10).pages, [4, 5, 6, 7, 8]);
});

test("cửa sổ năm trang lùi lại cho đủ năm ở cuối danh sách", () => {
  for (const page of [8, 9, 10]) assert.deepEqual(getPagination(page, 100, 10).pages, [6, 7, 8, 9, 10]);
});

test("trang hiện tại vượt quá tổng số trang vẫn hiện năm trang cuối", () => {
  assert.deepEqual(getPagination(99, 100, 10), { totalPages: 10, pages: [6, 7, 8, 9, 10] });
});

test("thẻ dòng họ xếp theo thứ tự admin, tất cả, từng dòng họ, chưa có dòng họ", () => {
  const cards = getClanCards(accounts, clans, t);
  assert.deepEqual(ids(cards), ["admin", "all", 1, 2, 3, "none"]);
  assert.deepEqual([cards[0], cards[1], cards[5]].map((card) => card.clan_name), [
    "admin.accounts.folders.adminFolder", "admin.accounts.folders.allFolder", "admin.accounts.folders.noneFolder",
  ]);
  assert.deepEqual(cards.filter((card) => card.is_admin_folder).map((card) => card.id), ["admin"]);
});

test("đếm admin riêng, không cộng vào dòng họ hay thẻ tất cả", () => {
  const counts = getClanCards(accounts, clans, t).map((card) => card.member_count);
  assert.deepEqual(counts, [2, 4, 2, 1, 0, 1]);
});

test("thẻ dòng họ giữ nguyên các trường khác và không sửa dữ liệu gốc", () => {
  const card = getClanCards(accounts, clans, t).find((item) => item.id === 1);
  assert.deepEqual(card, { id: 1, clan_name: "Họ Nguyễn", province: "Đà Nẵng", member_count: 2 });
  assert.equal("member_count" in clans[0], false);
});

test("chưa có tài khoản và dòng họ nào thì vẫn có ba thẻ cố định với số đếm 0", () => {
  assert.deepEqual(getClanCards([], [], t).map((card) => [card.id, card.member_count]), [["admin", 0], ["all", 0], ["none", 0]]);
});

test("ô tìm dòng họ trống hoặc chỉ có khoảng trắng trả lại đủ thẻ", () => {
  const cards = getClanCards(accounts, clans, t);
  assert.deepEqual(filterClanCards(cards, ""), cards);
  assert.deepEqual(filterClanCards(cards, "   "), cards);
});

test("tìm dòng họ theo tên có dấu, bỏ qua chữ hoa và khoảng trắng hai đầu", () => {
  const cards = clans.map((clan) => ({ ...clan, member_count: 0 }));
  assert.deepEqual(ids(filterClanCards(cards, "nguyễn")), [1]);
  assert.deepEqual(ids(filterClanCards(cards, "  TRẦN ")), [2]);
  assert.deepEqual(ids(filterClanCards(cards, "họ")), [1, 2, 3]);
});

test("tìm dòng họ theo số thành viên khớp cả một phần con số", () => {
  const cards = [{ id: 1, clan_name: "Họ Lê", member_count: 12 }, { id: 2, clan_name: "Họ Vũ", member_count: 7 }, { id: 3, clan_name: "Họ Đỗ" }];
  assert.deepEqual(ids(filterClanCards(cards, "12")), [1]);
  assert.deepEqual(ids(filterClanCards(cards, "2")), [1]);
  assert.deepEqual(ids(filterClanCards(cards, "0")), [3]);
});

test("tìm dòng họ không khớp gì thì rỗng, thẻ thiếu tên không gây lỗi", () => {
  assert.deepEqual(filterClanCards([{ id: 1, clan_name: null, member_count: 3 }, { id: 2, clan_name: "Họ Lê" }], "xyzw"), []);
  assert.deepEqual(filterClanCards([], "lê"), []);
});

test("mỗi trang có 20 thẻ dòng họ, trang cuối lấy phần còn lại", () => {
  assert.equal(FOLDERS_PER_PAGE, 20);
  const cards = range(45);
  assert.deepEqual(ids(paginateClanCards(cards, 1)), ids(cards).slice(0, 20));
  assert.deepEqual(ids(paginateClanCards(cards, 2)), ids(cards).slice(20, 40));
  assert.deepEqual(ids(paginateClanCards(cards, 3)), [41, 42, 43, 44, 45]);
});

test("trang thẻ dòng họ vượt quá tổng số trang hoặc danh sách rỗng trả về rỗng", () => {
  assert.deepEqual(paginateClanCards(range(20), 2), []);
  assert.deepEqual(paginateClanCards([], 1), []);
});

test("thẻ tất cả và khi chưa chọn thẻ đều hiện mọi tài khoản trừ admin", () => {
  assert.deepEqual(filterIds({ clan: "all" }), [3, 4, 5, 6]);
  assert.deepEqual(filterIds({ clan: null }), [3, 4, 5, 6]);
});

test("thẻ admin chỉ hiện admin, kể cả admin có gắn dòng họ", () => {
  assert.deepEqual(filterIds({ clan: "admin" }), [1, 2]);
});

test("chọn dòng họ thì khớp clan_id dạng số lẫn chuỗi và không kèm admin", () => {
  assert.deepEqual(filterIds({ clan: 1 }), [3, 4]);
  assert.deepEqual(filterIds({ clan: "1" }), [3, 4]);
  assert.deepEqual(filterIds({ clan: 3 }), []);
});

test("thẻ chưa có dòng họ chỉ hiện tài khoản thường thiếu clan_id", () => {
  assert.deepEqual(filterIds({ clan: "none" }), [6]);
});

test("lọc vai trò khớp role_id dạng số lẫn chuỗi", () => {
  assert.deepEqual(filterIds({ role: "2" }), [3]);
  assert.deepEqual(filterIds({ role: "3" }), [4, 5, 6]);
  assert.deepEqual(filterIds({ role: "1", clan: "admin" }), [1, 2]);
});

test("tìm tài khoản theo tên có dấu, bỏ qua chữ hoa và khoảng trắng hai đầu", () => {
  assert.deepEqual(filterIds({ search: "  VĂN AN " }), [3]);
  assert.deepEqual(filterIds({ search: "nguyễn thị bình" }), [4]);
});

test("tìm tài khoản theo email và theo tên dòng họ", () => {
  assert.deepEqual(filterIds({ search: "AN.NGUYEN@MAIL" }), [3]);
  assert.deepEqual(filterIds({ search: "họ trần" }), [5]);
});

test("ô tìm, vai trò và dòng họ phải cùng khớp", () => {
  assert.deepEqual(filterIds({ search: "họ nguyễn", role: "3", clan: 1 }), [4]);
  assert.deepEqual(filterIds({ search: "họ nguyễn", role: "3", clan: 2 }), []);
});

test("tìm không khớp gì hoặc danh sách rỗng trả về rỗng", () => {
  assert.deepEqual(filterIds({ search: "xyzw" }), []);
  assert.deepEqual(filterAccounts([], "", "all", "all", t), []);
});

test("mỗi trang có 10 tài khoản, trang cuối lấy phần còn lại", () => {
  assert.equal(ACCOUNTS_PER_PAGE, 10);
  assert.deepEqual(ids(paginateAccounts(range(23), 1)), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  assert.deepEqual(ids(paginateAccounts(range(23), 3)), [21, 22, 23]);
});

test("trang tài khoản vượt quá tổng số trang hoặc danh sách rỗng trả về rỗng", () => {
  assert.deepEqual(paginateAccounts(range(10), 2), []);
  assert.deepEqual(paginateAccounts([], 1), []);
});

test("tên thẻ đang chọn khớp id dạng số lẫn chuỗi", () => {
  const cards = getClanCards(accounts, clans, t);
  assert.equal(getSelectedClanName(cards, 2, t), "Họ Trần");
  assert.equal(getSelectedClanName(cards, "2", t), "Họ Trần");
  assert.equal(getSelectedClanName(cards, "none", t), "admin.accounts.folders.noneFolder");
});

test("chưa chọn thẻ, thẻ không còn hoặc thẻ thiếu tên thì dùng tên thẻ tất cả", () => {
  const cards = [...getClanCards(accounts, clans, t), { id: 9, clan_name: "" }];
  for (const selected of [null, 404, 9]) assert.equal(getSelectedClanName(cards, selected, t), "admin.accounts.folders.allFolder");
  assert.equal(getSelectedClanName([], 1, t), "admin.accounts.folders.allFolder");
});
