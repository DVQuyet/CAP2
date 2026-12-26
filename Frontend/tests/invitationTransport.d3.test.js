import test from "node:test";
import assert from "node:assert/strict";
import { stubModule, translate } from "./helpers.reactHarness.js";

stubModule("i18n/i18n.js", { default: { t: translate } });
const { verifyInvitation, acceptInvitation } = await import("../src/api/invitationService.js");

test("token có dấu cộng, ký tự dành riêng và tiếng Việt giữ đúng một tham số", async (t) => {
  const token = "A+B/Đ?x=1&lang=en#x";
  const fetch = t.mock.method(globalThis, "fetch", async () => Response.json({ valid: true }));
  assert.deepEqual(await verifyInvitation(token), { valid: true });
  const url = new URL(fetch.mock.calls[0].arguments[0]);
  assert.equal(url.pathname, "/api/invitations/verify");
  assert.deepEqual([...url.searchParams], [["token", token]]);
  assert.equal(url.hash, "");
});

test("thiếu token gửi chuỗi rỗng, lỗi trang HTML dùng thông báo xác minh", async (t) => {
  const fetch = t.mock.method(globalThis, "fetch", async () => new Response("gateway", { status: 502 }));
  await assert.rejects(verifyInvitation(null), { status: 502, message: "apiErrors.invitation.verify", data: {} });
  assert.equal(new URL(fetch.mock.calls[0].arguments[0]).searchParams.get("token"), "");
});

test("nhận lời mời gửi token trong body và giữ mã lỗi hết hạn", async (t) => {
  const payload = { token: "ABC+Đ", display_name: "Đinh Ánh" };
  const data = { code: "EXPIRED", message: "Đã hết hạn" };
  const fetch = t.mock.method(globalThis, "fetch", async () => Response.json(data, { status: 410 }));
  await assert.rejects(acceptInvitation(payload), { status: 410, message: data.message, data });
  const [url, options] = fetch.mock.calls[0].arguments;
  assert.ok(url.endsWith("/api/invitations/accept"));
  assert.equal(options.method, "POST");
  assert.deepEqual(options.headers, { "Content-Type": "application/json" });
  assert.deepEqual(JSON.parse(options.body), payload);
});
