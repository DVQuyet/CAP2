import test from "node:test";
import assert from "node:assert/strict";
import { renderOffsetFor, sceneCanvasSize } from "../src/features/tree/model/scene/bounds.js";
import { CANVAS_PADDING } from "../src/features/tree/model/config.js";

test("cây rỗng và cây nhỏ giữ kích thước tối thiểu, không tự dịch cây đã đủ lề", () => {
  const minimum = sceneCanvasSize();
  assert.ok(minimum.width > 0 && minimum.height > 0);
  assert.deepEqual(sceneCanvasSize([{ x: 0, y: 0, width: 100, height: 60 }]), minimum);
  assert.deepEqual(renderOffsetFor([]), { x: 0, y: 0 });
  assert.deepEqual(renderOffsetFor([{ tree_x: 2 * CANVAS_PADDING, tree_y: CANVAS_PADDING }]), { x: 0, y: 0 });
});

test("lề trái và trên có thể do hai người khác nhau quyết định", () => {
  const people = [{ tree_x: -80, tree_y: 50 }, { tree_x: 10, tree_y: -30 }];
  const offset = renderOffsetFor(people);
  assert.equal(people[0].tree_x + offset.x, CANVAS_PADDING);
  assert.equal(people[1].tree_y + offset.y, CANVAS_PADDING);
});

test("vùng vẽ bao cả mép phải thẻ và đường gấp có tọa độ thập phân vượt đáy", () => {
  const node = { x: 4000, y: 1000, width: 200, height: 60 };
  const line = { d: "M -50 60 L 90 3000 Q 90 3012.5 100 3012.5" };
  assert.deepEqual(sceneCanvasSize([node], [line]), {
    width: 4200 + CANVAS_PADDING,
    height: 3012.5 + CANVAS_PADDING,
  });
});
