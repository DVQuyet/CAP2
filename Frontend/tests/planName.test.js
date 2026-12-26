// Tên gói cước dịch theo mã gói: bản tiếng Anh không còn "The Miễn phí plan…"; gói lạ giữ tên gốc.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { localizedPlanName, planCodeKey } from "../src/shared/utils/planName.js";
import { codedErrorMessage } from "../src/shared/utils/apiErrorCodes.js";

const locale = (lng) => JSON.parse(readFileSync(new URL(`../src/i18n/locales/${lng}.json`, import.meta.url), "utf8"));
// t tối giản như i18next: tra key theo dấu chấm, thay {{biến}}, thiếu key thì trả defaultValue hoặc chính key.
const translator = (dict) => (key, options = {}) => {
  const found = key.split(".").reduce((node, part) => node?.[part], dict);
  if (typeof found !== "string") return options.defaultValue ?? key;
  return found.replace(/{{(\w+)}}/g, (_, name) => String(options[name] ?? ""));
};
const en = translator(locale("en"));
const vi = translator(locale("vi"));
const FREE = { plan_code: "FREE", plan_name: "Miễn phí" };

test("mã gói đưa về khóa i18n", () => {
  assert.equal(planCodeKey("FREE"), "free");
  assert.equal(planCodeKey(" Family Plus "), "plus");
  assert.equal(planCodeKey("FAMILY_PLUS"), "plus");
  assert.equal(planCodeKey("Gói thử 2"), "g_i_th_2");
  assert.equal(planCodeKey(null), "");
});

test("gói có trong danh mục: tên theo ngôn ngữ đang dùng, lấy theo code chứ không theo tên trong DB", () => {
  assert.equal(localizedPlanName(FREE, en), "Free");
  assert.equal(localizedPlanName(FREE, vi), "Miễn phí");
  assert.equal(localizedPlanName({ code: "pro", name: "Chuyên nghiệp" }, en), "Pro");
  assert.equal(localizedPlanName({ plan_code: "PLUS", plan_name: "Gia đình lớn" }, en), "Family Plus");
});

test("gói lạ hoặc thiếu dữ liệu: giữ tên gốc, không hiện khóa i18n", () => {
  assert.equal(localizedPlanName({ plan_code: "VIP_2027", plan_name: "Gói Đại tộc" }, en), "Gói Đại tộc");
  assert.equal(localizedPlanName({ plan_name: "Gói Đại tộc" }, en), "Gói Đại tộc");
  assert.equal(localizedPlanName({ plan_code: "VIP_2027" }, en), "VIP_2027");
  assert.equal(localizedPlanName(null, en), "");
  assert.equal(localizedPlanName(FREE, (key) => key), "Miễn phí", "t trả lại chính khóa thì coi như chưa dịch");
  assert.equal(localizedPlanName(FREE, null), "Miễn phí");
});

test("câu báo giới hạn gói: bản tiếng Anh không lẫn tên gói tiếng Việt", () => {
  const billing = { ...FREE, person_limit: 50, current_people: 50, account_limit: 5, current_accounts: 5 };
  const people = codedErrorMessage({ code: "PERSON_LIMIT_REACHED", billing }, en);
  const accounts = codedErrorMessage({ data: { code: "ACCOUNT_LIMIT_REACHED", billing } }, en);
  assert.match(people, /^The Free plan allows up to 50 people/);
  assert.match(accounts, /^The Free plan allows up to 5 login accounts/);
  assert.match(codedErrorMessage({ code: "PERSON_LIMIT_REACHED", billing }, vi), /^Gói Miễn phí cho tối đa 50 người/);
  const custom = { ...billing, plan_code: "VIP_2027", plan_name: "Đại tộc" };
  assert.match(codedErrorMessage({ code: "PERSON_LIMIT_REACHED", billing: custom }, en), /^The Đại tộc plan/);
});
