import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { isEmailChange, profileUpdateBody, emailChangeErrorMessage } from "../src/shared/utils/profileEmailChange.js";

const t = (key) => key;
const form = {
  display_name: "Đỗ Mai", email: "moi@example.org", surname: "Đỗ", middle_name: "", first_name: "Mai",
  hometown: "Huế", generation: "3", current_password: "Mat-Khau-2026",
};

test("chỉ coi là đổi email khi khác email đang dùng (không tính hoa thường, khoảng trắng, ô trống)", () => {
  assert.equal(isEmailChange("mai@example.org", "moi@example.org"), true);
  assert.equal(isEmailChange("mai@example.org", " MAI@Example.org "), false);
  assert.equal(isEmailChange("mai@example.org", ""), false);
  assert.equal(isEmailChange(undefined, "moi@example.org"), true);
});

test("mật khẩu hiện tại chỉ được gửi khi đổi email", () => {
  assert.equal(profileUpdateBody(form, 3, true).current_password, "Mat-Khau-2026");
  const plain = profileUpdateBody(form, 3, false);
  assert.equal("current_password" in plain, false);
  assert.deepEqual(Object.keys(plain).sort(), ["display_name", "email", "first_name", "generation", "hometown", "middle_name", "surname"]);
  assert.equal(plain.generation, 3);
});

test("mã lỗi đổi email của máy chủ có câu vi và en; mã khác để nơi gọi dùng câu chung", () => {
  const codes = ["CURRENT_PASSWORD_REQUIRED", "CURRENT_PASSWORD_INCORRECT", "EMAIL_INVALID"];
  for (const locale of ["vi", "en"]) {
    const dict = JSON.parse(readFileSync(new URL(`../src/i18n/locales/${locale}.json`, import.meta.url), "utf8"));
    const lookup = (key) => key.split(".").reduce((node, part) => node?.[part], dict);
    for (const code of codes) {
      const message = emailChangeErrorMessage({ status: 400, code }, lookup);
      assert.equal(typeof message, "string", `${locale} ${code}`);
      assert.ok(message.length > 10, `${locale} ${code}`);
    }
    for (const key of ["passwordLabel", "saved"]) assert.ok(lookup(`shared.profile.emailChange.${key}`), `${locale} ${key}`);
  }
  assert.equal(emailChangeErrorMessage({ status: 400, data: { code: "EMAIL_INVALID" } }, t), "shared.profile.emailChange.emailInvalid");
  assert.equal(emailChangeErrorMessage({ status: 400, code: "KHAC" }, t), "");
  assert.equal(emailChangeErrorMessage(null, t), "");
});
