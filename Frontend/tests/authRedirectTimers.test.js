// Chuyển trang hẹn giờ sau khi đặt lại mật khẩu hoặc đăng ký: đã rời đi thì không bị kéo sang trang khác.
import test from "node:test";
import assert from "node:assert/strict";
import { deferred, find, findAll, memoryStorage, mount, settle, stubModule } from "./helpers.reactHarness.js";

const visited = [];
let reply;
const answer = () => { reply = deferred(); return reply.promise; };
globalThis.localStorage = memoryStorage();
globalThis.window = { addEventListener() {}, removeEventListener() {} };
globalThis.document = { body: { style: {} } };
stubModule("react-router-dom", {
  Link: () => null, useNavigate: () => (path) => visited.push(path), useSearchParams: () => [new URLSearchParams()],
});
stubModule("api/authService.js", {
  requestPasswordResetAPI: async () => ({ success: true }), resetPasswordWithCodeAPI: answer, registerAPI: answer,
  fetchSocialRegistrationProfileAPI: async () => ({}),
});
const { default: ForgotPassword } = await import("../src/features/auth/pages/ForgotPassword.jsx");
const { default: Register } = await import("../src/features/auth/pages/Register.jsx");

const submit = (view) => find(view.result, (node) => node.type === "form").props.onSubmit({ preventDefault() {} });

async function resetPassword() {
  visited.length = 0;
  const view = mount(() => ForgotPassword());
  submit(view);
  await settle();
  findAll(view.result, (node) => node.props.autoComplete === "new-password").forEach((node) => node.props.onChange({ target: { value: "MatKhau#2026" } }));
  submit(view);
  return view;
}

test("quên mật khẩu: ở lại trang thì tự về đăng nhập, rời trang trước hoặc sau khi có kết quả thì không", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const finish = async () => { reply.resolve({ success: true }); await settle(); };

  await resetPassword();
  await finish();
  t.mock.timers.tick(1200);
  assert.deepEqual(visited, ["/login"]);

  const leftAfter = await resetPassword();
  await finish();
  leftAfter.unmount();
  t.mock.timers.tick(1200);
  assert.deepEqual(visited, []);

  const leftBefore = await resetPassword();
  leftBefore.unmount();
  await finish();
  t.mock.timers.tick(1200);
  assert.deepEqual(visited, []);
});

test("đăng ký trong hộp thoại: đóng hộp thoại thì không bị đưa sang trang chờ duyệt", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const register = async (closeEarly) => {
    visited.length = 0;
    const props = { isOpen: true, onClose() { props.isOpen = false; } };
    const view = mount(() => Register(props));
    const fill = {
      surname: "Trần", first_name: "Mai", display_name: "Trần Mai", birth_date: "01/02/1990", email: "mai@example.org",
      password: "MatKhau#2026", hometown: "Nam Định", clan_id: "3",
    };
    Object.entries(fill).forEach(([name, value]) => {
      find(view.result, (node) => node.props.name === name).props.onChange({ target: { name, value, type: "text" } });
    });
    const terms = find(view.result, (node) => node.props.type === "checkbox");
    terms.props.onChange({ target: { name: terms.props.name, type: "checkbox", checked: true } });
    submit(view);
    reply.resolve({ success: true });
    await settle();
    if (closeEarly) { props.onClose(); view.rerender(); }
    t.mock.timers.tick(650);
  };
  await register(false);
  assert.deepEqual(visited, ["/waiting"]);
  await register(true);
  assert.deepEqual(visited, []);
});
