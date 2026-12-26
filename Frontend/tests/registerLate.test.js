// Đăng ký trong hộp thoại: đóng rồi mở lại trước khi máy chủ trả lời thì phản hồi cũ không đụng vào lần mở mới.
import test from "node:test";
import assert from "node:assert/strict";
import { deferred, find, mount, settle, stubModule } from "./helpers.reactHarness.js";

globalThis.document = { body: { style: {} } };
globalThis.window = { addEventListener() {}, removeEventListener() {} };
const visited = [];
const requests = [];
stubModule("react-router-dom", { Link: () => null, useNavigate: () => (path) => visited.push(path), useSearchParams: () => [new URLSearchParams()] });
stubModule("api/authService.js", {
  fetchSocialRegistrationProfileAPI: async () => ({}),
  registerAPI: () => { const call = deferred(); requests.push(call); return call.promise; },
});
const { default: Register } = await import("../src/features/auth/pages/Register.jsx");

const FORM = { surname: "Đinh", first_name: "An", display_name: "Đinh An", email: "an@example.test", password: "matkhau123", birth_date: "01/02/1990", hometown: "Hà Nội", clan_id: "3" };
const field = (page, name) => find(page.result, (node) => node.props.name === name);
const type = (page, name, value) => field(page, name).props.onChange({ target: { name, value } });
const submitButton = (page) => find(page.result, (node) => node.props.type === "submit");

function openDialog() {
  visited.length = 0;
  requests.length = 0;
  const state = { isOpen: true };
  const page = mount(() => Register({ isOpen: state.isOpen, onClose: () => state.closed = true }));
  const show = (isOpen) => { state.isOpen = isOpen; page.rerender(); };
  Object.entries(FORM).forEach(([name, value]) => type(page, name, value));
  field(page, "termsAccepted").props.onChange({ target: { name: "termsAccepted", type: "checkbox", checked: true } });
  const submit = () => find(page.result, (node) => node.type === "form").props.onSubmit({ preventDefault() {} });
  return { page, show, submit, state };
}

test("phản hồi của lần mở trước không xóa form đang gõ, không chuyển trang", async (context) => {
  context.mock.timers.enable({ apis: ["setTimeout"] });
  const { page, show, submit } = openDialog();
  submit();
  assert.equal(requests.length, 1);
  show(false);
  show(true);
  assert.equal(Boolean(submitButton(page).props.disabled), false, "lần mở mới không bị khóa nút gửi");
  type(page, "first_name", "Bình");
  requests[0].resolve({ message: "ok" });
  await settle();
  context.mock.timers.tick(700);
  assert.equal(field(page, "first_name").props.value, "Bình");
  assert.deepEqual(visited, []);
});

test("vẫn để hộp mở thì báo thành công và chuyển sang trang chờ", async (context) => {
  context.mock.timers.enable({ apis: ["setTimeout"] });
  const { page, submit } = openDialog();
  submit();
  requests[0].resolve({ message: "ok" });
  await settle();
  context.mock.timers.tick(700);
  assert.equal(field(page, "first_name").props.value, "");
  assert.deepEqual(visited, ["/waiting"]);
});
