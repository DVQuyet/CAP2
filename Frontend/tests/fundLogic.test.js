import test from "node:test";
import assert from "node:assert/strict";

import {
  amountInputValue,
  buildApprovePayload,
  buildCampaignPayload,
  buildCampaignUpdates,
  buildExpensePayload,
  campaignYears,
  filterCampaigns,
  findManagerPersonId,
  findMemberArray,
  formatCurrency,
  formatMoneyInput,
  getCurrentUserFromStorage,
  initialApprovalData,
  initialCampaignForm,
  initialGeneralTx,
  moneyToNumber,
  normalizeMembers,
  summarizeFund,
  translateCategory,
  translateMethod,
} from "../src/features/fund/model/fundLogic.js";

const t = (key, opts) => (opts ? key + JSON.stringify(opts) : key);

// ───────── Người dùng hiện tại ─────────
const fakeStorage = (entries) => ({ getItem: (k) => (k in entries ? entries[k] : null) });

test("getCurrentUserFromStorage: bóc user/account, bỏ key không phải JSON, trả null khi rỗng", () => {
  assert.deepEqual(getCurrentUserFromStorage(fakeStorage({ user: JSON.stringify({ user: { id: 1 } }) })), { id: 1 });
  assert.deepEqual(getCurrentUserFromStorage(fakeStorage({ user: "{hỏng", currentUser: JSON.stringify({ account: { id: 2 } }) })), { id: 2 });
  assert.deepEqual(getCurrentUserFromStorage(fakeStorage({ profile: JSON.stringify({ id: 3 }) })), { id: 3 });
  assert.equal(getCurrentUserFromStorage(fakeStorage({})), null);
});

// ───────── Thành viên ─────────
test("findMemberArray: mảng trực tiếp, khóa quen thuộc, lồng nhau, mảng trông giống thành viên", () => {
  const arr = [{ id: 1 }];
  assert.equal(findMemberArray(arr), arr);
  assert.equal(findMemberArray({ members: arr }), arr);
  assert.equal(findMemberArray({ data: { people: arr } }), arr);
  assert.equal(findMemberArray({ lạ: arr }), arr);
  // Hành vi hiện tại: mảng không giống thành viên vẫn được trả về qua nhánh đệ quy.
  assert.deepEqual(findMemberArray({ lạ: [{ foo: 1 }] }), [{ foo: 1 }]);
  assert.deepEqual(findMemberArray({ lạ: 5 }), []);
  assert.deepEqual(findMemberArray(null), []);
  assert.deepEqual(findMemberArray("x"), []);
});

test("normalizeMembers: lấy id theo thứ tự ưu tiên, tên dự phòng, bỏ người không có id", () => {
  const out = normalizeMembers({ members: [
    { person_id: 5, id: 9, full_name: "An" },
    { id: 7, email: "b@x.vn" },
    { id: 8 },
    { name: "Không id" },
  ] }, t);
  assert.deepEqual(out.map((m) => m.id), [5, 7, 8]);
  assert.equal(out[0].display_name, "An");
  assert.equal(out[1].display_name, "b@x.vn");
  assert.equal(out[2].display_name, 'fund.placeholders.memberId{"id":8}');
});

test("findManagerPersonId: ưu tiên person_id, rồi person.id, rồi khớp account_id, cuối cùng rỗng", () => {
  const members = [{ id: 11, account_id: 4 }];
  assert.equal(findManagerPersonId({ person_id: 1 }, members), 1);
  assert.equal(findManagerPersonId({ person: { id: 2 } }, members), 2);
  assert.equal(findManagerPersonId({ id: "4" }, members), 11);
  assert.equal(findManagerPersonId({ id: 99 }, members), "");
  assert.equal(findManagerPersonId(null, members), "");
});

// ───────── Mặc định form ─────────
test("giá trị khởi tạo của form đợt thu, chi quỹ và duyệt", () => {
  const now = new Date(2026, 2, 5);
  assert.equal(initialCampaignForm(now).year, 2026);
  assert.equal(initialCampaignForm(now).contribution_unit_definition, "males_only");
  assert.equal(initialCampaignForm(now).qr_code_media_id, null);
  assert.equal(initialCampaignForm(now).target_goal, "");
  const tx = initialGeneralTx(now);
  assert.equal(tx.date, "05/03/2026");
  assert.equal(tx.type, "expense");
  assert.equal(tx.method, "Tiền mặt");
  assert.equal(tx.category, "Khác");
  assert.equal(tx.paid_to_manager, false);
  assert.deepEqual(initialApprovalData(), { transaction_id: null, status: "approved", manager_note: "", evidence_media_id: null, person_name: "", amount: 0 });
});

// ───────── Tiền và nhãn ─────────
test("formatMoneyInput/moneyToNumber: bỏ ký tự không phải số, phân tách nghìn, đọc ngược", () => {
  assert.equal(formatMoneyInput("1200000"), "1.200.000");
  assert.equal(formatMoneyInput(formatMoneyInput("1200000") + "0"), "12.000.000");
  assert.equal(moneyToNumber("1.200.000"), 1200000);
  assert.equal(moneyToNumber("300000.00"), 300000);
  assert.equal(formatMoneyInput("abc"), "");
  assert.equal(formatMoneyInput(null), "");
  assert.equal(formatMoneyInput("12.5k"), "125");
  assert.equal(moneyToNumber("1,200,000"), 1200000);
  assert.equal(moneyToNumber(""), 0);
  assert.equal(moneyToNumber(undefined), 0);
  assert.equal(moneyToNumber("x"), 0);
  assert.equal(moneyToNumber(500), 500);
});

test("amountInputValue: số tiền DECIMAL của máy chủ thành số nguyên để gửi lại được, trống khi chưa đặt mức đóng", () => {
  assert.equal(amountInputValue("300000.00"), "300000");
  assert.equal(amountInputValue(250000), "250000");
  assert.equal(amountInputValue("0.00"), "");
  assert.equal(amountInputValue(null), "");
  assert.equal(formatMoneyInput(amountInputValue("300000.00")), "300.000");
});

test("formatCurrency: VND kiểu vi-VN, rỗng thành 0", () => {
  assert.match(formatCurrency(1500000), /^1\.500\.000\s*₫$/);
  assert.match(formatCurrency(null), /^0\s*₫$/);
});

test("translateCategory/translateMethod: khóa i18n cho giá trị đã biết, giữ nguyên giá trị lạ", () => {
  assert.equal(translateCategory("Khác", t), "common.other");
  assert.equal(translateCategory("Sự kiện", t), "common.event");
  assert.equal(translateCategory("Khuyến học", t), "fund.modal.cashExpense.categories.study");
  assert.equal(translateCategory("Thăm hỏi", t), "fund.modal.cashExpense.categories.visit");
  assert.equal(translateCategory("Vận hành", t), "fund.modal.cashExpense.categories.ops");
  assert.equal(translateCategory("Khác lạ", t), "Khác lạ");
  assert.equal(translateMethod("Tiền mặt", t), "fund.methods.cash");
  assert.equal(translateMethod("Chuyển khoản", t), "fund.methods.transfer");
  assert.equal(translateMethod("Ví", t), "Ví");
});

// ───────── Thống kê ─────────
test("summarizeFund: tổng thu/chi chỉ tính đã duyệt, chờ duyệt tách riêng, đếm đợt đang mở", () => {
  const transactions = [
    { id: 1, type: "income", status: "approved", amount: "1000" },
    { id: 2, type: "income", status: "pending", amount: 500 },
    { id: 3, type: "expense", status: "approved", amount: 300 },
    { id: 4, type: "expense", status: "rejected", amount: 999 },
    { id: 5, type: "income", status: "approved", amount: null },
  ];
  const s = summarizeFund(transactions, [{ status: "open" }, { status: "closed" }, { status: "open" }]);
  assert.equal(s.totalIncome, 1000);
  assert.equal(s.totalExpense, 300);
  assert.equal(s.currentBalance, 700);
  assert.deepEqual(s.pendingTransactions.map((x) => x.id), [2]);
  assert.deepEqual(s.mainLedgerTransactions.map((x) => x.id), [1, 3, 5]);
  assert.equal(s.activeCampaignCount, 2);
  const empty = summarizeFund([], []);
  assert.equal(empty.currentBalance, 0);
});

test("filterCampaigns: lọc theo năm và tháng của hạn chót; năm rỗng là tất cả", () => {
  const campaigns = [
    { id: 1, year: 2026, deadline: "2026-03-15T00:00:00" },
    { id: 2, year: 2026, deadline: null },
    { id: 3, year: 2025, deadline: "2025-03-10T00:00:00" },
  ];
  assert.deepEqual(filterCampaigns(campaigns, 2026, "").map((c) => c.id), [1, 2]);
  assert.deepEqual(filterCampaigns(campaigns, "2026", "3").map((c) => c.id), [1]);
  assert.deepEqual(filterCampaigns(campaigns, "", "3").map((c) => c.id), [1, 3]);
  assert.deepEqual(filterCampaigns(campaigns, "", "").map((c) => c.id), [1, 2, 3]);
});

test("campaignYears: năm duy nhất cộng năm hiện tại, giảm dần", () => {
  assert.deepEqual(campaignYears([{ year: 2024 }, { year: 2026 }, { year: 2024 }], 2025), [2026, 2025, 2024]);
  assert.deepEqual(campaignYears([], 2026), [2026]);
  assert.deepEqual(campaignYears([{ year: 2026 }, { year: "2025" }, { year: null }], 2026), [2026, 2025]);
});

// ───────── Payload ─────────
test("buildCampaignPayload: chuyển tiền sang số và hạn chót sang ISO", () => {
  const form = { ...initialCampaignForm(new Date(2026, 0, 1)), name: "Quỹ", amount_per_member: "200,000", target_goal: "5,000,000", deadline: "31/12/2026" };
  const p = buildCampaignPayload(form);
  assert.equal(p.amount_per_member, 200000);
  assert.equal(p.target_goal, 5000000);
  assert.equal(p.deadline, "2026-12-31");
  assert.equal(p.name, "Quỹ");
  assert.equal(p.contribution_unit_definition, "males_only");
  assert.equal(buildCampaignPayload({ ...form, deadline: "" }).deadline, null);
  assert.equal(buildCampaignPayload({ ...form, deadline: "sai" }).deadline, null);
});

test("buildCampaignUpdates: chỉ chuẩn hóa amount_per_member khi có, không đổi đầu vào", () => {
  const updates = { status: "closed" };
  assert.deepEqual(buildCampaignUpdates(updates), { status: "closed" });
  assert.deepEqual(buildCampaignUpdates({ amount_per_member: "1,500" }), { amount_per_member: 1500 });
  const input = { amount_per_member: "1,500" };
  buildCampaignUpdates(input);
  assert.equal(input.amount_per_member, "1,500");
});

test("buildApprovePayload: chỉ gửi ba trường", () => {
  assert.deepEqual(
    buildApprovePayload({ transaction_id: 9, status: "rejected", manager_note: "thiếu", evidence_media_id: 3, amount: 5 }),
    { transaction_id: 9, status: "rejected", manager_note: "thiếu" },
  );
});

test("buildExpensePayload: tiền số, ngày ISO, recipient_note từ purpose_note, id rỗng thành null", () => {
  const p = buildExpensePayload({
    ...initialGeneralTx(new Date(2026, 5, 1)),
    amount: "1,000,000", note: "Mua hoa", purpose_note: "Cho bác A", date: "02/06/2026",
    person_id: "12", recipient_person_id: "", campaign_id: "", paid_to_manager: true,
  });
  assert.equal(p.amount, 1000000);
  assert.equal(p.recipient_note, "Cho bác A");
  assert.equal(p.date, "2026-06-02");
  assert.equal(p.person_id, null);
  assert.equal(p.recipient_person_id, null);
  assert.equal(p.campaign_id, null);
  assert.equal(p.paid_to_manager, true);
  assert.equal(p.note, "Mua hoa");
  assert.equal(p.purpose_note, "Cho bác A", "vẫn giữ purpose_note do spread từ form");
  const withIds = buildExpensePayload({ ...initialGeneralTx(), recipient_person_id: 4, campaign_id: 7, date: "" });
  assert.equal(withIds.recipient_person_id, 4);
  assert.equal(withIds.campaign_id, 7);
  assert.equal(withIds.date, null);
});
