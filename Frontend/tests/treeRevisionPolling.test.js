import test from "node:test";
import assert from "node:assert/strict";
import { deferred, mount, settle, stubModule } from "./helpers.reactHarness.js";
import { REVISION_POLL_MS } from "../src/features/tree/model/treeRevision.js";

stubModule("services/api.js", { buildApiUrl: (path) => path });
stubModule("services/socket.js", { onSocketEvent: () => () => {} });
const { useEditorRevisionWatch } = await import("../src/features/tree/hooks/useTreeRevisionWatch.js");

function watch(t, role, clanId) {
  const intervals = new Map();
  const pending = [];
  const reloads = [];
  const win = Object.assign(new EventTarget(), {
    setInterval(fn, ms) { intervals.set(ms, fn); return ms; },
    clearInterval(ms) { intervals.delete(ms); },
  });
  const doc = Object.assign(new EventTarget(), { visibilityState: "visible" });
  let view;
  t.after(() => view?.unmount());
  for (const [key, value] of Object.entries({ window: win, document: doc, localStorage: { getItem: () => null } })) {
    const original = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { configurable: true, value });
    t.after(() => original ? Object.defineProperty(globalThis, key, original) : delete globalThis[key]);
  }
  let now = 100000;
  t.mock.method(Date, "now", () => now);
  t.mock.method(globalThis, "fetch", (url) => {
    const request = deferred();
    pending.push({ url, reply: (revision) => request.resolve({ ok: true, json: async () => ({ revision }) }) });
    return request.promise;
  });
  const editor = {
    currentAccount: { id: 21, role_name: role }, enableRealtime: true, clan: { id: clanId },
    onReload: () => reloads.push(editor.clan.id),
  };
  view = mount(() => useEditorRevisionWatch({ revision: "100", watchRevision: true },
    { editor, dialogs: {}, layout: {}, person: {}, drag: {} }));
  return {
    editor, view, pending, reloads,
    close() { view.unmount(); view = null; },
    focus: () => win.dispatchEvent(new Event("focus")),
    visibility(state) { doc.visibilityState = state; doc.dispatchEvent(new Event("visibilitychange")); },
    poll() { now += REVISION_POLL_MS; intervals.get(REVISION_POLL_MS)(); },
  };
}

test("admin mở lại tab và kiểm định kỳ theo đúng họ hiện tại", async (t) => {
  const w = watch(t, "admin", 9);
  w.visibility("hidden");
  w.poll();
  assert.equal(w.pending.length, 0);
  w.visibility("visible");
  w.focus();
  assert.equal(w.pending.length, 1);
  assert.equal(w.pending[0].url, "/api/tree-revision?clan_id=9");
  w.pending[0].reply("100");
  await settle();
  w.editor.clan = { id: 4 };
  w.view.rerender();
  w.poll();
  assert.equal(w.pending[1].url, "/api/tree-revision?clan_id=4");
  w.pending[1].reply("101");
  await settle();
  assert.deepEqual(w.reloads, [4]);
});

test("đổi họ cùng revision không nhận phản hồi cũ hay phải chờ hết thời gian chặn hỏi", async (t) => {
  const w = watch(t, "admin", 9);
  w.focus();
  w.editor.clan = { id: 4 };
  w.view.rerender();
  w.pending[0].reply("101");
  await settle();
  assert.deepEqual(w.reloads, []);
  w.focus();
  assert.equal(w.pending[1].url, "/api/tree-revision?clan_id=4");
  w.pending[1].reply("101");
  await settle();
  assert.deepEqual(w.reloads, [4]);
});

test("thông báo đang hoãn của một họ không xuất hiện lại khi đổi họ rồi quay về", async (t) => {
  const w = watch(t, "admin", 9);
  w.editor.saving = true;
  w.focus();
  w.pending[0].reply("101");
  await settle();
  assert.equal(w.view.result.stale, true);
  for (const id of [4, 9]) {
    w.editor.clan = { id };
    w.view.rerender();
    assert.equal(w.view.result.stale, false);
  }
  assert.deepEqual(w.reloads, []);
});

for (const role of ["member", "manager"]) {
  test(`${role} vẫn nhận thay đổi của họ mình và bỏ qua kết quả sau khi đóng cây`, async (t) => {
    const w = watch(t, role, 4);
    w.poll();
    w.pending[0].reply("101");
    await settle();
    assert.deepEqual(w.reloads, [4]);
    w.poll();
    w.close();
    w.pending[1].reply("102");
    await settle();
    assert.deepEqual(w.reloads, [4]);
  });
}
