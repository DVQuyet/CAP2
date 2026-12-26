// Request của phiên cũ trả 401/403 sau khi người khác đã đăng nhập thì không được đăng xuất phiên mới.
import test from "node:test";
import assert from "node:assert/strict";
import { memoryStorage, stubModule } from "./helpers.reactHarness.js";

const visited = [];
let respond;
globalThis.localStorage = memoryStorage();
globalThis.window = {
  fetch: () => new Promise((resolve) => { respond = (status, body) => resolve(new Response(JSON.stringify(body), { status })); }),
  location: { pathname: "/user/dashboard", search: "", assign: (url) => visited.push(url) },
};
stubModule("i18n/i18n.js", { default: { t: (key) => key } });
stubModule("shared/utils/toast.js", { notify() {} });
const { installSessionGuard } = await import("../src/services/sessionGuard.js");
installSessionGuard("");

const login = (token) => localStorage.setItem("auth_token", token);
const request = (token) => window.fetch("/api/member/dashboard", { headers: { Authorization: `Bearer ${token}` } });

test("401 hoặc bị khóa của phiên A không đụng tới phiên B vừa đăng nhập", async () => {
  for (const [status, body] of [[401, { code: "TOKEN_INVALID" }], [403, { code: "ACCOUNT_DISABLED" }]]) {
    login("token-A");
    const late = request("token-A");
    login("token-B");
    respond(status, body);
    assert.equal((await late).status, status);
    assert.equal(localStorage.getItem("auth_token"), "token-B");
    assert.deepEqual(visited, []);
  }
});

test("401 của chính phiên đang dùng vẫn đăng xuất và về trang đăng nhập", async () => {
  login("token-B");
  const current = request("token-B");
  respond(401, { code: "TOKEN_INVALID" });
  await current;
  assert.equal(localStorage.getItem("auth_token"), null);
  assert.deepEqual(visited, ["/login?redirect=%2Fuser%2Fdashboard"]);
});
