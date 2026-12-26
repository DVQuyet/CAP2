import assert from "node:assert/strict";
import test from "node:test";

const store = new Map();
globalThis.localStorage = {
  getItem: (key) => store.get(key) ?? null, setItem: (key, value) => store.set(key, String(value)), removeItem: (key) => store.delete(key),
};
const { getAuthToken, getMediaToken, logout, persistAuthSession, setMediaToken } = await import("../src/shared/utils/auth.js");
const { createMediaTokenLoader } = await import("../src/shared/utils/mediaTokenLoader.js");

// Máy chủ giả: giữ yêu cầu lại, test quyết định lúc nào trả lời.
function setup(options = {}) {
  store.clear();
  const sent = [];
  const load = createMediaTokenLoader({
    getSession: getAuthToken, getToken: getMediaToken, setToken: setMediaToken,
    request: (session, signal) => new Promise((resolve, reject) => sent.push({ session, signal, resolve, reject })), ...options,
  });
  return { load, sent };
}
const signIn = (name) => persistAuthSession({ token: `login-${name}`, user: { name } });

test("A đăng xuất khi đang lấy token, B đăng nhập: phản hồi muộn của A không thành token của B", async () => {
  for (const lateFirst of [true, false]) {
    const { load, sent } = setup();
    signIn("A");
    const a = load();
    logout();
    signIn("B");
    const b = load();
    assert.deepEqual(sent.map((item) => item.session), ["login-A", "login-B"], "B phải có yêu cầu riêng");
    assert.equal(sent[0].signal.aborted, true);
    const answers = [() => { sent[0].resolve("anh-A"); return a; }, () => { sent[1].resolve("anh-B"); return b; }];
    const results = [];
    for (const answer of lateFirst ? answers : answers.reverse()) {
      results.push(await answer());
      assert.notEqual(getMediaToken(), "anh-A");
    }
    assert.equal(getMediaToken(), "anh-B");
    assert.ok(results.includes(null) && results.includes("anh-B"));
  }
});

test("đăng xuất rồi phản hồi mới về: không lưu lại gì; B đăng nhập mà chưa gọi cũng không nhận token của A", async () => {
  for (const next of [null, "B"]) {
    const { load, sent } = setup();
    signIn("A");
    const a = load();
    logout();
    if (next) signIn(next);
    sent[0].resolve("anh-A");
    assert.equal(await a, null);
    assert.equal(getMediaToken(), null);
  }
});

test("đăng xuất và đổi tài khoản đều xóa token ảnh đang có", async () => {
  const { load, sent } = setup();
  signIn("A");
  setMediaToken("anh-A");
  assert.equal(await load(), "anh-A");
  assert.equal(sent.length, 0);
  signIn("B"); // đăng nhập đè, không qua đăng xuất
  assert.equal(getMediaToken(), null);
  setMediaToken("anh-B");
  logout();
  assert.equal(getMediaToken(), null);
  assert.equal(await load(), null, "chưa đăng nhập thì không hỏi máy chủ");
  assert.equal(sent.length, 0);
});

test("cùng phiên: gọi nhiều lần chỉ gửi một yêu cầu; lỗi hay quá giờ không ném và cho thử lại", async () => {
  const { load, sent } = setup({ timeoutMs: 20 });
  signIn("A");
  const first = load();
  assert.equal(load(), first);
  sent[0].reject(new Error("mạng"));
  assert.equal(await first, null);
  const second = load();
  sent[1].signal.addEventListener("abort", () => sent[1].reject(new Error("aborted")));
  assert.equal(await second, null);
  const third = load();
  sent[2].resolve("anh-A");
  assert.equal(await third, "anh-A");
  assert.equal(sent.length, 3);
});
