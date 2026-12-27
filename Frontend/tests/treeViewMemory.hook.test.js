import test from "node:test";
import assert from "node:assert/strict";
import { mount, memoryStorage, stubModule } from "./helpers.reactHarness.js";
import { buildViewMemoryKey } from "../src/features/tree/model/viewMemory.js";
import { createAutoFitGuard } from "../src/features/tree/utils/tree-editor/autoFitGuard.js";

stubModule("features/tree/hooks/useTreeEditorView.js", { useTreeFullscreen: () => () => {} });
const { useEditorFit } = await import("../src/features/tree/hooks/useEditorFit.js");

function openTree(t) {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const localStorage = memoryStorage();
  const key = buildViewMemoryKey(7, 3);
  localStorage.setItem(key, '{"v":2,"account":7,"clan":3,"scale":0.5,"center":{"x":800,"y":520}}');
  const writes = t.mock.method(localStorage, "setItem");
  globalThis.window = { localStorage, setTimeout, clearTimeout };
  const state = {};
  let change;
  const instance = { onChange(fn) { change = fn; return () => { change = null; }; } };
  const api = {
    state, instance,
    setTransform(positionX, positionY, scale) {
      Object.assign(state, { positionX, positionY, scale });
      change?.({ state });
    },
  };
  const viewport = { getBoundingClientRect: () => ({ width: 1000, height: 600 }) };
  const view = {
    transformApiRef: { current: api }, viewportRef: { current: viewport }, transformReady: 1, autoFit: createAutoFitGuard(),
  };
  const editor = { currentAccount: { id: 7 }, clan: { id: 3 } };
  const treeViewMode = {
    collapsedIds: new Set(),
    resetCollapse() { treeViewMode.collapsedIds = new Set([7]); },
  };
  const scene = {
    treeViewMode, displayNodes: [{ x: 0, y: 0, width: 100, height: 100 }],
    displayNodeByPersonId: new Map(), generationLanes: [],
  };
  const fit = mount(() => useEditorFit(editor, view, scene, { treeStyle: {} }, {}, { draggingId: null, draggingLineId: null }));
  t.after(() => {
    fit.unmount();
    delete globalThis.window;
  });
  const tick = (ms) => t.mock.timers.tick(ms);
  tick(90);
  return { fit, api, treeViewMode, writes, tick, read: () => JSON.parse(localStorage.getItem(key)) };
}

test("kéo không đổi mức zoom chỉ ghi một lần sau 500 ms, gập nhánh không thay góc đã nhớ", (t) => {
  const { fit, api, treeViewMode, writes, tick, read } = openTree(t);
  assert.deepEqual(api.state, { positionX: 100, positionY: 40, scale: 0.5 });
  for (let x = 101; x <= 150; x++) api.setTransform(x, 40, 0.5);
  tick(499);
  assert.equal(writes.mock.callCount(), 0);
  tick(1);
  assert.equal(writes.mock.callCount(), 1);
  assert.deepEqual(read().center, { x: 700, y: 520 });
  treeViewMode.resetCollapse();
  fit.rerender();
  tick(90);
  tick(600);
  assert.equal(writes.mock.callCount(), 1);
  assert.deepEqual(read().center, { x: 700, y: 520 });
});

test("vừa màn hình hủy lượt ghi chờ, giữ nguyên nhánh và không lưu hoạt ảnh", (t) => {
  const { fit, api, treeViewMode, tick, read } = openTree(t);
  api.setTransform(150, 40, 0.5);
  fit.result.fitTreeToScreen(260, { fitAll: true });
  tick(600);
  assert.equal(read(), null);
  assert.equal(treeViewMode.collapsedIds.size, 0);
});

test("về mặc định luôn canh lại dù các nhánh đã ở trạng thái mặc định", (t) => {
  const { fit, api, treeViewMode, tick, read } = openTree(t);
  for (let i = 0; i < 2; i++) {
    api.setTransform(150, 40, 0.5);
    tick(500);
    fit.result.resetView();
    assert.deepEqual([...treeViewMode.collapsedIds], [7]);
    fit.rerender();
    tick(90);
    tick(600);
    assert.equal(read(), null);
    assert.equal(api.state.scale, 1);
  }
});

test("giảm chuyển động: cuộn ngay sau khi gập không bị lần kiểm tra hoạt ảnh đặt lại", (t) => {
  const { fit, api, treeViewMode, tick, read } = openTree(t);
  window.matchMedia = () => ({ matches: true });
  treeViewMode.resetCollapse();
  fit.rerender();
  tick(90);
  assert.equal(api.state.scale, 1);
  api.setTransform(180, 60, 0.8);
  tick(600);
  assert.equal(read().scale, 0.8);
  assert.deepEqual(api.state, { positionX: 180, positionY: 60, scale: 0.8 });
});
