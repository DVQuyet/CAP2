import test from "node:test";
import assert from "node:assert/strict";
import { memoryStorage, stubModule, translate } from "./helpers.reactHarness.js";

stubModule("i18n/i18n.js", { default: { t: translate } });
const { API_BASE_URL, buildApiUrl, apiRequest, postJson } = await import("../src/services/api.js");

function storage(t, token) {
  const previous = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  const value = memoryStorage();
  if (token) value.setItem("auth_token", token);
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value });
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, "localStorage", previous);
    else delete globalThis.localStorage;
  });
}

test("ghép đường dẫn tương đối và giữ nguyên URL tuyệt đối cùng query đã mã hóa", () => {
  assert.equal(buildApiUrl(), API_BASE_URL + "/");
  assert.equal(buildApiUrl("api/a?name=%C3%81"), API_BASE_URL + "/api/a?name=%C3%81");
  assert.equal(buildApiUrl("/api/a"), API_BASE_URL + "/api/a");
  const full = "HTTPS://example.test/a?name=%C3%81";
  assert.equal(buildApiUrl(full), full);
});

test("postJson gửi tiếng Việt, token và kiểu nội dung JSON", async (t) => {
  storage(t, "phiên");
  const fetch = t.mock.method(globalThis, "fetch", async () => Response.json({ id: 8 }));
  const body = { title: "Họp họ" };
  assert.deepEqual(await postJson("api/tasks", body), { id: 8 });
  const [url, options] = fetch.mock.calls[0].arguments;
  assert.equal(url, API_BASE_URL + "/api/tasks");
  assert.equal(options.method, "POST");
  assert.equal(options.headers.Authorization, "Bearer phiên");
  assert.equal(options.headers["Content-Type"], "application/json");
  assert.deepEqual(JSON.parse(options.body), body);
});

test("tải FormData không tự gán boundary và ưu tiên header do người gọi đặt", async (t) => {
  storage(t, "old");
  const fetch = t.mock.method(globalThis, "fetch", async () => new Response(null, { status: 204 }));
  const body = new FormData();
  body.set("title", "Đính kèm");
  assert.deepEqual(await apiRequest("/upload", { body, headers: { Authorization: "Bearer new" } }), {});
  const options = fetch.mock.calls[0].arguments[1];
  assert.equal(options.body, body);
  assert.deepEqual(options.headers, { Authorization: "Bearer new" });
});

test("lỗi hạn mức giữ nguyên dữ liệu cho luồng xác nhận", async (t) => {
  storage(t);
  const data = { error: "Vượt mức", code: "LIMIT", level: "warning", requiresConfirmation: true, billing: { limit: 1 } };
  t.mock.method(globalThis, "fetch", async () => Response.json(data, { status: 409 }));
  await assert.rejects(apiRequest("/save"), { message: data.error, status: 409, data, code: data.code,
    level: "warning", requiresConfirmation: true, billing: data.billing });
});

test("phản hồi không phải JSON giữ mã HTTP, dùng khóa dịch và không gửi token trống", async (t) => {
  storage(t);
  const fetch = t.mock.method(globalThis, "fetch", async () => new Response("gateway", { status: 502 }));
  await assert.rejects(apiRequest("/data"), { status: 502, message: "apiErrors.generic", data: {} });
  assert.equal(fetch.mock.calls[0].arguments[1].headers.Authorization, undefined);
});
