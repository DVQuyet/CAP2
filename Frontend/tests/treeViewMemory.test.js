import test from "node:test";
import assert from "node:assert/strict";

import {
  VIEW_MEMORY_PREFIX, VIEW_MEMORY_VERSION, buildViewMemoryKey, isDefaultScale, parseViewMemory, rescaleAroundCenter,
  restoreView, serializeViewMemory, shouldClearView, treeCenter,
} from "../src/features/tree/model/viewMemory.js";
import { buildCollapseStorageKey } from "../src/features/tree/utils/tree-editor/treeCollapse.js";

const owner = { accountId: 7, clanId: 3 };

test("khóa nhớ góc nhìn: theo tài khoản + dòng họ, có tiền tố riêng; thiếu một trong hai thì không có khóa", () => {
  assert.equal(buildViewMemoryKey(7, 3), `${VIEW_MEMORY_PREFIX}.7.3`);
  assert.equal(buildViewMemoryKey("7", "3"), buildViewMemoryKey(7, 3));
  assert.notEqual(buildViewMemoryKey(7, 3), buildViewMemoryKey(8, 3));
  assert.notEqual(buildViewMemoryKey(7, 3), buildViewMemoryKey(7, 4));
  assert.notEqual(buildViewMemoryKey(7, 3), buildCollapseStorageKey(7, 3));
  for (const [account, clan] of [[null, 3], [7, undefined], [0, 3], ["abc", 3], [7, -1], [1.5, 3]]) {
    assert.equal(buildViewMemoryKey(account, clan), null);
  }
});

test("ghi rồi đọc lại đúng mức thu phóng, dữ liệu có số phiên bản", () => {
  const raw = serializeViewMemory({ ...owner, scale: 0.75 });
  assert.equal(JSON.parse(raw).v, VIEW_MEMORY_VERSION);
  assert.deepEqual(parseViewMemory(raw, owner), { scale: 0.75 });
  assert.deepEqual(parseViewMemory(serializeViewMemory({ accountId: "7", clanId: "3", scale: 1.2 }), { accountId: "7", clanId: "3" }), { scale: 1.2 });
});

test("dữ liệu của tài khoản khác hoặc dòng họ khác bị bỏ qua dù nằm nhầm khóa", () => {
  const raw = serializeViewMemory({ ...owner, scale: 0.75 });
  assert.equal(parseViewMemory(raw, { accountId: 8, clanId: 3 }), null);
  assert.equal(parseViewMemory(raw, { accountId: 7, clanId: 4 }), null);
  assert.equal(parseViewMemory(raw, {}), null);
  assert.equal(parseViewMemory(raw), null);
});

test("dữ liệu hỏng, khác phiên bản, mức thu phóng vô lý: trả null, không văng lỗi", () => {
  const withScale = (scale) => JSON.stringify({ v: VIEW_MEMORY_VERSION, account: 7, clan: 3, scale });
  const bad = [
    null, undefined, "", "{", "null", "[]", "12", "\"x\"", 42, {},
    JSON.stringify({ v: VIEW_MEMORY_VERSION + 1, account: 7, clan: 3, scale: 1 }),
    JSON.stringify({ account: 7, clan: 3, scale: 1 }),
    withScale("1"), withScale(0), withScale(-2), withScale(null), JSON.stringify({ v: VIEW_MEMORY_VERSION, account: 7, clan: 3 }),
    `{"v":${VIEW_MEMORY_VERSION},"account":7,"clan":3,"scale":1e999}`,
  ];
  for (const raw of bad) assert.equal(parseViewMemory(raw, owner), null, String(raw));
});

test("mức thu phóng ngoài giới hạn của màn hình đang dùng được kéo về biên", () => {
  const raw = (scale) => serializeViewMemory({ ...owner, scale });
  assert.deepEqual(parseViewMemory(raw(0.12), { ...owner, minScale: 0.18, maxScale: 2.6 }), { scale: 0.18 });
  assert.deepEqual(parseViewMemory(raw(9), { ...owner, minScale: 0.18, maxScale: 2.6 }), { scale: 2.6 });
  assert.deepEqual(parseViewMemory(raw(0.5), { ...owner, minScale: 0.18, maxScale: 2.6 }), { scale: 0.5 });
});

test("đổi mức thu phóng giữ nguyên điểm đang ở giữa khung", () => {
  const size = { width: 1000, height: 600 };
  const fit = { x: 100, y: 40, scale: 0.5 };
  const next = rescaleAroundCenter(fit, size, 1);
  assert.equal(next.scale, 1);
  const centerOf = (view) => ({ x: (size.width / 2 - view.x) / view.scale, y: (size.height / 2 - view.y) / view.scale });
  assert.deepEqual(centerOf(next), centerOf(fit));
  assert.deepEqual(rescaleAroundCenter(fit, size, 0.5), fit);
  for (const scale of [0, -1, NaN, Infinity, null, undefined, "x"]) assert.equal(rescaleAroundCenter(fit, size, scale), fit);
  assert.deepEqual(rescaleAroundCenter({ x: 0, y: 0, scale: 0 }, size, 1), { x: 0, y: 0, scale: 0 });
});

test("mức thu phóng bằng mức cây tự canh là mặc định, không cần nhớ; chưa canh lần nào thì không coi là mặc định", () => {
  assert.equal(isDefaultScale(0.5, 0.5), true);
  assert.equal(isDefaultScale(0.505, 0.5), true);
  assert.equal(isDefaultScale(0.6, 0.5), false);
  assert.equal(isDefaultScale(0.5, null), false);
  assert.equal(isDefaultScale(0.5, undefined), false);
  assert.equal(isDefaultScale(NaN, 0.5), false);
});

test("v1 chỉ khôi phục mức thu phóng, lấy tâm từ lần canh mới", () => {
  const saved = parseViewMemory('{"v":1,"account":7,"clan":3,"scale":0.75}', owner);
  assert.deepEqual(saved, { scale: 0.75 });
  const fit = { x: 100, y: 40, scale: 0.5 };
  const size = { width: 1000, height: 600 };
  assert.deepEqual(restoreView(fit, size, saved), rescaleAroundCenter(fit, size, 0.75));
});

test("v2 giữ tâm tọa độ cây khi đổi cỡ cửa sổ và giới hạn thu phóng", () => {
  const center = treeCenter({ positionX: 100, positionY: 40, scale: 0.5 }, { width: 1000, height: 600 });
  assert.deepEqual(center, { x: 800, y: 520 });
  const raw = serializeViewMemory({ ...owner, center, scale: 0.5 });
  assert.equal(JSON.parse(raw).v, 2);
  assert.deepEqual(parseViewMemory(raw, owner), { scale: 0.5, center });
  const saved = parseViewMemory(raw, { ...owner, minScale: 0.75 });
  assert.deepEqual(restoreView({}, { width: 600, height: 1000 }, saved), { x: -300, y: 110, scale: 0.75 });
});

test("v2 loại dữ liệu có tâm hỏng hoặc không hữu hạn", () => {
  for (const center of [null, [], {}, { x: 1 }, { x: null, y: 0 }, { x: 0, y: '1' }]) {
    assert.equal(parseViewMemory(JSON.stringify({ v: 2, account: 7, clan: 3, scale: 1, center }), owner), null);
  }
  assert.equal(parseViewMemory('{"v":2,"account":7,"clan":3,"scale":1,"center":{"x":1e999,"y":0}}', owner), null);
});

test("chỉ vừa màn hình và về mặc định xóa góc nhìn đã nhớ", () => {
  for (const action of ["fitScreen", "resetView"]) assert.equal(shouldClearView(action), true);
  for (const action of ["autoFit", "collapseDefault", "expandAll", "pan", "zoom", undefined]) {
    assert.equal(shouldClearView(action), false);
  }
});
