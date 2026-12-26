// Đăng nhập Google/Facebook: đã rời trang chờ và đăng nhập tài khoản khác thì phản hồi muộn không ghi đè phiên mới.
import test from "node:test";
import assert from "node:assert/strict";
import { deferred, memoryStorage, mount, settle, stubModule } from "./helpers.reactHarness.js";

globalThis.localStorage = memoryStorage();
const visited = [];
let me;
const navigate = (path) => visited.push(path);
const params = [new URLSearchParams("token=token-A")];
stubModule("react-router-dom", { Link: () => null, useNavigate: () => navigate, useSearchParams: () => params });
stubModule("api/authService.js", { exchangeOAuthCodeAPI: async () => "token-A", fetchMeAPI: () => { me = deferred(); return me.promise; } });
stubModule("services/mediaToken.js", { ensureMediaToken: async () => null });
const { default: AuthCallback } = await import("../src/features/auth/pages/AuthCallback.jsx");

test("rời trang trước khi có thông tin tài khoản thì không lưu phiên; ở lại thì lưu và vào trang chính", async () => {
  const left = mount(() => AuthCallback());
  left.unmount();
  localStorage.setItem("auth_token", "token-B");
  me.resolve({ user: { id: 1, role_id: 3, profile_completed: 1 } });
  await settle();
  assert.equal(localStorage.getItem("auth_token"), "token-B");
  assert.deepEqual(visited, []);

  mount(() => AuthCallback());
  me.resolve({ user: { id: 1, role_id: 3, profile_completed: 1 } });
  await settle();
  assert.equal(localStorage.getItem("auth_token"), "token-A");
  assert.deepEqual(visited, ["/user/dashboard"]);
});
