// Chữ người dùng nhìn thấy ở trang quỹ của thành viên, trang hồ sơ và trang gói dịch vụ.
import test from "node:test";
import assert from "node:assert/strict";
import { stubModule } from "./helpers.reactHarness.js";
import {
  formatMemberCurrency, getContributionUnitLabel, getMethodLabel, paymentMethods,
} from "../src/features/fund/model/memberFund.js";
import { personName, profileStatusText } from "../src/features/member/model/profileText.js";

// billingLabels.js lấy chữ kỳ hạn từ i18n dùng chung, không qua `t` truyền vào; tiền tố "i18n:" để phân biệt hai nguồn.
stubModule("i18n/i18n.js", { default: { t: (key) => `i18n:${key}` } });
const { getBillingLabels } = await import("../src/features/billing-payment/model/billingLabels.js");

const t = (key) => key;
// Ghi lại cả khóa lẫn giá trị mặc định mà mã truyền cho hàm dịch.
const tWithDefault = (key, options) => (options ? { key, defaultValue: options.defaultValue } : key);
const labels = getBillingLabels(tWithDefault);
const MONTH = "i18n:billingPayment.period.month";
const YEAR = "i18n:billingPayment.period.year";
const LIFETIME = "i18n:billingPayment.period.lifetime";

test("phương thức chuyển khoản và tiền mặt dùng khóa dịch", () => {
  assert.deepEqual(paymentMethods, { transfer: "Chuyển khoản", cash: "Tiền mặt" });
  assert.equal(getMethodLabel("Chuyển khoản", t), "fund.methods.transfer");
  assert.equal(getMethodLabel("Tiền mặt", t), "fund.methods.cash");
});

test("phương thức lạ hiện nguyên chữ đã lưu", () => {
  assert.equal(getMethodLabel("Ví điện tử", t), "Ví điện tử");
});

test("thiếu phương thức thì coi là tiền mặt", () => {
  for (const method of ["", null, undefined]) assert.equal(getMethodLabel(method, t), "fund.methods.cash");
});

test("đơn vị đóng góp chỉ nam giới có nhãn riêng", () => {
  assert.equal(getContributionUnitLabel("males_only", t), "fund.member.contributionUnits.malesOnly");
});

test("đơn vị đóng góp khác hoặc thiếu đều là mọi người trưởng thành", () => {
  for (const unit of ["adults_all", "khác", "", undefined]) {
    assert.equal(getContributionUnitLabel(unit, t), "fund.member.contributionUnits.adultsAll");
  }
});

test("tiền quỹ có dấu chấm ngăn hàng nghìn và ký hiệu đồng", () => {
  assert.match(formatMemberCurrency(300000), /^300\.000\s*₫$/);
  assert.match(formatMemberCurrency(1250000), /^1\.250\.000\s*₫$/);
});

test("tiền quỹ nhận chuỗi số từ máy chủ, số 0 và số âm", () => {
  assert.match(formatMemberCurrency("300000.00"), /^300\.000\s*₫$/);
  assert.match(formatMemberCurrency(0), /^0\s*₫$/);
  assert.match(formatMemberCurrency(-50000), /^-50\.000\s*₫$/);
});

test("tên người ưu tiên tên hiển thị", () => {
  assert.equal(personName({ display_name: "Bác Ba", surname: "Nguyễn", first_name: "An" }, t), "Bác Ba");
});

test("không có tên hiển thị thì ghép họ, tên đệm và tên", () => {
  assert.equal(personName({ display_name: "", surname: "Nguyễn", middle_name: "Văn", first_name: "An" }, t), "Nguyễn Văn An");
});

test("ghép tên bỏ qua phần trống, không thừa khoảng trắng", () => {
  assert.equal(personName({ surname: "Nguyễn", middle_name: null, first_name: "An" }, t), "Nguyễn An");
  assert.equal(personName({ first_name: "An" }, t), "An");
});

test("không có tên nào thì dùng chữ thành viên dự phòng", () => {
  for (const person of [{}, { surname: "", first_name: null }, null, undefined]) {
    assert.equal(personName(person, t), "posts.modal.detail.member");
  }
});

test("trạng thái duyệt hồ sơ có nhãn cho chờ duyệt, đã duyệt và bị từ chối", () => {
  assert.equal(profileStatusText("pending", t), "member.profile.status.pending");
  assert.equal(profileStatusText("approved", t), "member.profile.status.approved");
  assert.equal(profileStatusText("rejected", t), "member.profile.status.rejected");
});

test("trạng thái hồ sơ lạ hoặc thiếu được coi là chưa gửi", () => {
  for (const status of ["draft", "", null, undefined]) assert.equal(profileStatusText(status, t), "member.profile.status.none");
});

test("đơn vị kỳ hạn theo chu kỳ tháng, năm và trọn đời, không phân biệt chữ hoa", () => {
  assert.equal(labels.getPlanPeriodUnit({ billing_cycle: "monthly" }), MONTH);
  assert.equal(labels.getPlanPeriodUnit({ billing_cycle: "YEARLY" }), YEAR);
  assert.equal(labels.getPlanPeriodUnit({ billing_cycle: "Lifetime" }), LIFETIME);
});

test("thiếu chu kỳ hoặc chu kỳ lạ thì tính theo tháng", () => {
  for (const plan of [{}, null, undefined, { billing_cycle: "free" }]) assert.equal(labels.getPlanPeriodUnit(plan), MONTH);
});

test("chữ kỳ đã mua lấy số kỳ của giao dịch, thiếu hoặc bằng 0 thì là một kỳ", () => {
  assert.equal(labels.getPeriodText({ billing_cycle: "monthly", period_quantity: 2 }), `2 ${MONTH}`);
  assert.equal(labels.getPeriodText({ billing_cycle: "yearly" }), `1 ${YEAR}`);
  assert.equal(labels.getPeriodText({ billing_cycle: "yearly", period_quantity: 0 }), `1 ${YEAR}`);
  assert.equal(labels.getPeriodText(undefined), `1 ${MONTH}`);
});

test("số kỳ truyền riêng được ưu tiên hơn số kỳ trong giao dịch", () => {
  assert.equal(labels.getPeriodText({ billing_cycle: "monthly", period_quantity: 2 }, 6), `6 ${MONTH}`);
});

test("gói trọn đời không đếm kỳ, nhận cả billing_cycle lẫn period_unit", () => {
  assert.equal(labels.getPeriodText({ billing_cycle: "lifetime", period_quantity: 3 }), LIFETIME);
  assert.equal(labels.getPeriodText({ period_unit: "lifetime" }, 5), LIFETIME);
});

test("tên gói tra theo mã gói, mặc định là tên lưu trong gói", () => {
  assert.deepEqual(labels.getPlanNameText({ code: "FAMILY_PRO", name: "Gói Pro" }), {
    key: "billingPayment.planCatalog.family_pro.name", defaultValue: "Gói Pro",
  });
  assert.deepEqual(labels.getPlanNameText({ code: "BASIC" }), {
    key: "billingPayment.planCatalog.basic.name", defaultValue: "BASIC",
  });
});

test("gói chỉ có tên thì tra theo tên, Family Plus quy về plus", () => {
  assert.deepEqual(labels.getPlanNameText({ name: "Family Plus" }), {
    key: "billingPayment.planCatalog.plus.name", defaultValue: "Family Plus",
  });
});

test("tên gói đọc được plan_code và plan_name của giao dịch", () => {
  assert.deepEqual(labels.getPlanNameText({ plan_code: "PRO", plan_name: "Gói Pro" }), {
    key: "billingPayment.planCatalog.pro.name", defaultValue: "Gói Pro",
  });
});

test("gói trống dùng khóa unknown và chữ không rõ", () => {
  for (const plan of [{}, null, undefined]) {
    assert.deepEqual(labels.getPlanNameText(plan), {
      key: "billingPayment.planCatalog.unknown.name", defaultValue: "billingPayment.history.unknown",
    });
  }
});

test("mô tả gói mặc định là mô tả đã lưu, thiếu thì để trống", () => {
  assert.deepEqual(labels.getPlanDescriptionText({ code: "BASIC", description: "Tới 100 người" }), {
    key: "billingPayment.planCatalog.basic.description", defaultValue: "Tới 100 người",
  });
  assert.deepEqual(labels.getPlanDescriptionText({ name: "Pro" }), {
    key: "billingPayment.planCatalog.pro.description", defaultValue: "",
  });
  assert.deepEqual(labels.getPlanDescriptionText(null), {
    key: "billingPayment.planCatalog.unknown.description", defaultValue: "",
  });
});

test("cổng thanh toán thủ công hoặc trống có nhãn riêng, cổng khác hiện nguyên tên", () => {
  for (const provider of ["manual", "", null, undefined]) {
    assert.equal(labels.getProviderLabel(provider), "billingPayment.history.manualProvider");
  }
  assert.equal(labels.getProviderLabel("sepay"), "sepay");
});

test("trạng thái giao dịch tra khóa chữ thường, mặc định giữ chữ gốc", () => {
  assert.deepEqual(labels.getStatusText("PAID"), { key: "billingPayment.statusLabel.paid", defaultValue: "PAID" });
});

test("giao dịch thiếu trạng thái được coi là chờ thanh toán", () => {
  for (const status of ["", null, undefined]) {
    assert.deepEqual(labels.getStatusText(status), { key: "billingPayment.statusLabel.pending", defaultValue: "pending" });
  }
});
