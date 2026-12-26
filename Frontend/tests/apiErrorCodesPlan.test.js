import assert from "node:assert/strict";
import test from "node:test";
import en from "../src/i18n/locales/en.json" with { type: "json" };
import vi from "../src/i18n/locales/vi.json" with { type: "json" };
import { codedErrorMessage } from "../src/shared/utils/apiErrorCodes.js";

// Dịch tên gói bằng danh mục thật, giữ lại khóa và tham số của câu báo để kiểm tra.
function translate(key, options) {
  if (key.startsWith("shared.apiErrorCodes.")) return { key, options };
  const value = key.split(".").reduce((entry, part) => entry?.[part], en);
  return value ?? options?.defaultValue ?? key;
}

const people = { plan_name: vi.billingPayment.planCatalog.free.name, person_limit: 50, current_people: 50 };
const accounts = { plan_name: people.plan_name, account_limit: 5, current_accounts: 5 };

test("giới hạn người dịch Miễn phí khi chỉ có plan_name", () => {
  const message = codedErrorMessage({ code: "PERSON_LIMIT_REACHED", billing: people }, translate);
  assert.deepEqual(message, {
    key: "shared.apiErrorCodes.personLimit",
    options: { plan: en.billingPayment.planCatalog.free.name, limit: 50, current: 50 },
  });
});

test("giới hạn tài khoản dịch Miễn phí khi chỉ có plan_name", () => {
  const message = codedErrorMessage({ data: { code: "ACCOUNT_LIMIT_REACHED", billing: accounts } }, translate);
  assert.deepEqual(message, {
    key: "shared.apiErrorCodes.accountLimit",
    options: { plan: en.billingPayment.planCatalog.free.name, limit: 5, current: 5 },
  });
});

test("ưu tiên plan_code khi có mã gói", () => {
  const billing = { ...people, plan_code: "PLUS", plan_name: "Gia đình lớn" };
  const message = codedErrorMessage({ code: "PERSON_LIMIT_REACHED", billing }, translate);
  assert.equal(message.options.plan, en.billingPayment.planCatalog.plus.name);
});

test("gói lạ giữ nguyên plan_name", () => {
  const billing = { ...people, plan_name: "Gói Đại tộc" };
  const message = codedErrorMessage({ code: "PERSON_LIMIT_REACHED", billing }, translate);
  assert.equal(message.options.plan, billing.plan_name);
});

test("thiếu person_limit dùng personLimitPlain", () => {
  const billing = { plan_name: people.plan_name, current_people: people.current_people };
  const message = codedErrorMessage({ code: "PERSON_LIMIT_REACHED", billing }, translate);
  assert.equal(message.key, "shared.apiErrorCodes.personLimitPlain");
});
