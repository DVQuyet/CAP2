// Đang gửi lời mời cho họ này thì không đổi được sang họ khác: phản hồi về sẽ xóa form và hiện đường dẫn của họ cũ.
import test from "node:test";
import assert from "node:assert/strict";
import { deferred, find, findAll, memoryStorage, mount, settle, stubModule } from "./helpers.reactHarness.js";

globalThis.localStorage = memoryStorage();
localStorage.setItem("auth_user", JSON.stringify({ role_id: 1 }));
let sending;
stubModule("services/api.js", { apiRequest: async () => ({ clans: [{ id: 3, clan_name: "Họ 3" }, { id: 7, clan_name: "Họ 7" }] }) });
stubModule("api/invitationService.js", {
  listInvitations: async () => ({ invitations: [] }),
  createInvitation: (payload) => { sending = { payload, ...deferred() }; return sending.promise; },
});
const { default: InvitationPage } = await import("../src/features/invitations/pages/InvitationPage.jsx");

test("các ô của form khóa trong lúc gửi, mở lại khi xong hoặc khi lỗi", async () => {
  const page = mount(() => InvitationPage());
  await settle();
  const fields = () => findAll(page.result, (node) => ["input", "select"].includes(node.type) && node.props.name);
  const locked = () => fields().map((field) => Boolean(field.props.disabled));
  const type = (name, value) => fields().find((field) => field.props.name === name).props.onChange({ target: { name, value } });
  const submit = () => find(page.result, (node) => node.type === "form").props.onSubmit({ preventDefault() {} });

  type("email", "an@example.org");
  type("clan_id", "3");
  submit();
  assert.deepEqual(sending.payload, { email: "an@example.org", role: "member", generation: 1, clan_id: 3 });
  assert.deepEqual(locked(), [true, true, true, true]);
  sending.resolve({ message: "ok", invite_link: "/moi/ho-3" });
  await settle();
  assert.deepEqual(locked(), [false, false, false, false]);
  assert.ok(find(page.result, (node) => node.props.value === "/moi/ho-3"));

  type("email", "binh@example.org");
  submit();
  sending.reject(Object.assign(new Error("Email đã được mời"), { status: 409 }));
  await settle();
  assert.deepEqual(locked(), [false, false, false, false]);
  assert.equal(fields()[0].props.value, "binh@example.org", "lỗi thì giữ nội dung đã nhập");
});
