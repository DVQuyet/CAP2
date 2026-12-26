import test from "node:test";
import assert from "node:assert/strict";
import { stubModule, translate } from "./helpers.reactHarness.js";

stubModule("i18n/i18n.js", { default: { t: translate } });
const { exchangeOAuthCodeAPI, requestPasswordResetAPI, registerAPI, fetchMeAPI, loginAPI } =
  await import("../src/api/authService.js");

test("đổi mã OAuth một lần qua POST, không đặt mã trên URL", async (t) => {
  const fetch = t.mock.method(globalThis, "fetch", async () => Response.json({ token: "ok" }));
  assert.equal(await exchangeOAuthCodeAPI("a+b=&"), "ok");
  const [url, options] = fetch.mock.calls[0].arguments;
  assert.ok(url.endsWith("/api/auth/oauth/exchange"));
  assert.equal(options.method, "POST");
  assert.deepEqual(JSON.parse(options.body), { code: "a+b=&" });
});

test("đổi mã thành công HTTP nhưng thiếu token vẫn báo lỗi", async (t) => {
  t.mock.method(globalThis, "fetch", async () => Response.json({ success: true }));
  await assert.rejects(exchangeOAuthCodeAPI("x"), { message: "apiErrors.auth.oauthCode" });
});

test("lỗi mạng khi xin mã đặt lại mật khẩu được dịch và giữ nguyên nguyên nhân", async (t) => {
  const cause = new TypeError("Failed to fetch");
  t.mock.method(globalThis, "fetch", async () => { throw cause; });
  await assert.rejects(requestPasswordResetAPI("a@example.test"), error => {
    assert.equal(error.message, "common.states.error.network");
    assert.equal(error.cause, cause);
    return true;
  });
});

test("đăng ký loại mã họ không nguyên trước khi gọi mạng, chuẩn hóa mã hợp lệ", async (t) => {
  t.mock.method(console, "error", () => {});
  const fetch = t.mock.method(globalThis, "fetch", async () => Response.json({ success: true }));
  for (const clan_id of [null, "0", "1.2", "3x"]) {
    await assert.rejects(registerAPI({ clan_id }), { message: "auth.register.errors.clanIdInvalid" });
  }
  assert.equal(fetch.mock.callCount(), 0);
  await registerAPI({ clan_id: " 3 ", display_name: "Nguyễn Ánh", gender: "2", role_id: 1 });
  assert.deepEqual(JSON.parse(fetch.mock.calls[0].arguments[1].body), {
    clan_id: 3, display_name: "Nguyễn Ánh", gender: 2, middle_name: "",
  });
});

test("đăng nhập chỉ gửi email và mật khẩu, giữ trạng thái chờ duyệt từ máy chủ", async (t) => {
  t.mock.method(console, "error", () => {});
  const data = { message: "Chờ duyệt", code: "ACCOUNT_PENDING" };
  const fetch = t.mock.method(globalThis, "fetch", async () => Response.json(data, { status: 403 }));
  const fields = { email: "a@example.test", password: "test" };
  await assert.rejects(loginAPI({ ...fields, role_id: 1 }), { status: 403, message: data.message, data });
  assert.deepEqual(JSON.parse(fetch.mock.calls[0].arguments[1].body), fields);
});

test("đọc hồ sơ dùng token vừa nhận và xử lý phản hồi lỗi không có JSON", async (t) => {
  const fetch = t.mock.method(globalThis, "fetch", async () => new Response("", { status: 401 }));
  await assert.rejects(fetchMeAPI("new"), { message: "auth.callback.noAccountInfo" });
  assert.deepEqual(fetch.mock.calls[0].arguments[1].headers, { Authorization: "Bearer new" });
});
