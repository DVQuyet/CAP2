import test from "node:test";
import assert from "node:assert/strict";
import { findTopCard } from "../src/features/tree/model/viewportFocus.js";
import { mobileFocusPosition } from "../src/features/tree/model/mobileViewport.js";

const single = { x: 150, y: 80, width: 100, height: 60, personIds: [1] };
const couple = { x: 240, y: 80, width: 120, height: 60, personIds: [2, 3] };

test("chỉ chọn thẻ hàng đầu, ưu tiên cặp khi được yêu cầu", () => {
  const lower = { ...couple, x: 140, y: 100 };
  const nodes = [lower, single, couple];
  assert.equal(findTopCard(nodes, 80, 200, false), single);
  assert.equal(findTopCard(nodes, 80, 200, true), couple);
  assert.equal(findTopCard(nodes, 40, 200, true), undefined);
  assert.equal(findTopCard([], 80, 200, false), undefined);
});

test("hai thẻ cùng số người thì chọn theo tâm thẻ, không theo mép trái", () => {
  const wider = { ...couple, x: 100, width: 200 };
  const nearEdge = { ...couple, x: 190 };
  assert.equal(findTopCard([nearEdge, wider], 80, 200, true), wider);
});

const view = { width: 400, scale: 1, padding: 20, top: 100, usableHeight: 600 };

test("thẻ sát mép trái được đẩy đủ lề, thẻ ngoài vùng nhìn không làm lệch tâm", () => {
  const edge = { ...single, x: -10 };
  assert.equal(mobileFocusPosition([single, edge], single, view).x, 30);
  const offscreen = { ...edge, y: 900 };
  assert.equal(mobileFocusPosition([single, offscreen], single, view).x, 0);
});

test("dịch ngang bị giới hạn bởi lề phải, thẻ cao không bị cắt đầu khi phóng to", () => {
  const anchor = { ...single, x: 15, width: 170, height: 200 };
  const result = mobileFocusPosition([anchor, { ...single, x: 0 }], anchor, { ...view, scale: 2 });
  assert.equal(result.x + (anchor.x + anchor.width) * result.scale, view.width - view.padding);
  assert.equal(result.y + anchor.y * result.scale, view.top);
});
