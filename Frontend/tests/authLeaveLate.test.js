// Rời trang (hoặc đóng hộp đăng nhập) khi đang gửi: phản hồi về muộn không ghi đè phiên khác và không kéo người dùng đi.
import test from "node:test";
import assert from "node:assert/strict";
import { deferred, find, memoryStorage, mount, settle, stubModule } from "./helpers.reactHarness.js";

globalThis.localStorage = memoryStorage();
globalThis.document = { body: { style: {} } };
globalThis.window = { addEventListener() {}, removeEventListener() {} };
const visited = [];
let reply;
const wait = () => { reply = deferred(); return reply.promise; };
const navigate = (path) => visited.push(path);
const params = [new URLSearchParams("token=moi")];
stubModule("react-router-dom", { Link: () => null, useNavigate: () => navigate, useSearchParams: () => params });
stubModule("api/authService.js", { loginAPI: wait });
stubModule("api/invitationService.js", { verifyInvitation: async () => ({ email: "a@example.test" }), acceptInvitation: wait, completeMyProfile: wait });
stubModule("services/mediaToken.js", { ensureMediaToken: async () => null });
stubModule("services/api.js", { buildApiUrl: (path) => path });
const { default: Login } = await import("../src/features/auth/pages/Login.jsx");
const { default: InviteAccept } = await import("../src/features/auth/pages/InviteAccept.jsx");
const { default: CompleteProfile } = await import("../src/features/auth/pages/CompleteProfile.jsx");

const session = (token) => ({ success: true, token, user: { id: 1, role_id: 3, status: "active", profile_completed: 1 } });
const fill = (page, values) => Object.entries(values).forEach(([name, value]) => {
  find(page.result, (node) => node.props.name === name).props.onChange({ target: { name, value } });
});
const submit = (page) => find(page.result, (node) => node.type === "form" || node.props.onSubmit).props.onSubmit({ preventDefault() {} });

async function start(render, values, token = null) {
  localStorage.clear?.();
  if (token) localStorage.setItem("auth_token", token);
  else localStorage.removeItem("auth_token");
  visited.length = 0;
  const page = mount(render);
  await settle();
  fill(page, values);
  submit(page);
  return page;
}

const PAGES = [
  ["đăng nhập", () => Login({}), { email: "a@example.test", password: "matkhau123" }, "/user/dashboard"],
  ["nhận lời mời", () => InviteAccept(), { password: "matkhau123", confirm_password: "matkhau123" }, "/complete-profile"],
];
for (const [name, render, values, next] of PAGES) {
  test(`${name}: rời trang thì bỏ phiên vừa nhận; ở lại thì lưu và đi tiếp`, async () => {
    const left = await start(render, values);
    left.unmount();
    localStorage.setItem("auth_token", "phien-khac");
    reply.resolve(session("A"));
    await settle();
    assert.equal(localStorage.getItem("auth_token"), "phien-khac");
    assert.deepEqual(visited, []);

    await start(render, values);
    reply.resolve(session("A"));
    await settle();
    assert.equal(localStorage.getItem("auth_token"), "A");
    assert.deepEqual(visited, [next]);
  });
}

test("hộp đăng nhập: đóng rồi mở lại thì phản hồi cũ không đăng nhập thay, nút gửi không bị khóa", async () => {
  let isOpen = true;
  const loggedIn = [];
  const page = await start(() => Login({ isOpen, onClose() {}, onLoginSuccess: (user) => loggedIn.push(user) }), { email: "a@example.test", password: "x" });
  isOpen = false; page.rerender();
  isOpen = true; page.rerender();
  assert.equal(Boolean(find(page.result, (node) => node.props.type === "submit").props.disabled), false);
  reply.resolve(session("A"));
  await settle();
  assert.equal(localStorage.getItem("auth_token"), null);
  assert.deepEqual(loggedIn, []);
});

test("hoàn thiện hồ sơ: rời trang thì không chuyển trang; vẫn cùng phiên thì ghi hồ sơ đã lưu, phiên khác thì không", async () => {
  const values = { full_name: "Đinh An", gender: "male" };
  const left = await start(() => CompleteProfile(), values, "A");
  left.unmount();
  reply.resolve(session("A2"));
  await settle();
  assert.equal(localStorage.getItem("auth_token"), "A2");
  assert.deepEqual(visited, []);

  const switched = await start(() => CompleteProfile(), values, "A");
  switched.unmount();
  localStorage.setItem("auth_token", "B");
  reply.resolve(session("A2"));
  await settle();
  assert.equal(localStorage.getItem("auth_token"), "B");
  assert.deepEqual(visited, []);

  await start(() => CompleteProfile(), values, "A");
  reply.resolve(session("A2"));
  await settle();
  assert.deepEqual(visited, ["/user/dashboard"]);
});
