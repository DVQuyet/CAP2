import test from "node:test";
import assert from "node:assert/strict";
import { mount, settle, stubModule } from "./helpers.reactHarness.js";

stubModule("services/api.js", { buildApiUrl: (path) => path });
stubModule("api/adminService.js", { getAdminClanTree: async (id) => ({ clan: { id }, revision: id === 1 ? 0 : undefined }) });
const listeners = new Set();
stubModule("services/socket.js", {
  onSocketEvent(event, handler) {
    assert.equal(event, "tree_updated");
    listeners.add(handler);
    return () => listeners.delete(handler);
  },
});
const { getTreeRevisionAPI } = await import("../src/features/tree/treeRevisionApi.js");

test("API hỏi đúng clan_id khi có, giữ đường dẫn cũ khi không truyền", async (t) => {
  const storage = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: { getItem: () => null } });
  t.after(() => {
    if (storage) Object.defineProperty(globalThis, "localStorage", storage);
    else delete globalThis.localStorage;
  });
  const fetch = t.mock.method(globalThis, "fetch", async () => ({ ok: true, json: async () => ({ revision: 0 }) }));
  assert.equal(await getTreeRevisionAPI(1), 0);
  await getTreeRevisionAPI();
  await getTreeRevisionAPI(null);
  assert.deepEqual(fetch.mock.calls.map(({ arguments: [url] }) => url), [
    "/api/tree-revision?clan_id=1", "/api/tree-revision", "/api/tree-revision",
  ]);
});

test("theo dõi cả phiên bản 0, giữ socket nếu chưa có phiên bản", async () => {
  const { shouldWatchAdminRevision } = await import("../src/features/admin/pages/useAdminTree.js");
  for (const revision of [0, "0", 1]) assert.equal(shouldWatchAdminRevision(revision), true);
  for (const revision of [undefined, null, ""]) assert.equal(shouldWatchAdminRevision(revision), false);
});

test("đổi họ thì bỏ phiên bản cũ và chỉ giữ socket của trang cho máy chủ cũ", async (t) => {
  const { useAdminTree } = await import("../src/features/admin/pages/useAdminTree.js");
  let clanId = 1;
  const view = mount(() => useAdminTree(clanId));
  t.after(() => {
    view.unmount();
    assert.equal(listeners.size, 0);
  });
  await settle();
  assert.equal(view.result.treeData.revision, 0);
  assert.equal(view.result.watchRevision, true);
  assert.equal(listeners.size, 0);
  clanId = 2;
  view.rerender();
  assert.equal(view.result.watchRevision, false);
  assert.equal(view.result.treeData.clan, null);
  assert.equal(view.result.treeData.revision, null);
  await settle();
  assert.equal(view.result.treeData.clan.id, 2);
  assert.equal(view.result.treeData.revision, null);
  assert.equal(listeners.size, 1);
  const [onUpdate] = listeners;
  // Các sự kiện bị bỏ qua không được đặt hẹn giờ tải lại (test không có window).
  onUpdate({ clan_id: 1 });
  onUpdate({ clan_id: 2, action: "tree_layout_updated" });
});
