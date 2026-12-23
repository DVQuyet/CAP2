import test from "node:test";
import assert from "node:assert/strict";
import { cardMiddleName, cardZoomLevel } from "../src/features/tree/model/cardLabels.js";
import { resolveRouteAxis } from "../src/features/tree/model/scene/routes.js";
import { bottomY, centerX } from "../src/features/tree/model/geometry.js";
import { UNION_CONNECTOR_STEP } from "../src/features/tree/model/config.js";
import { treeSceneApi } from "./fixtures/treeSceneApi.js";
import { buildSample } from "./fixtures/treeSamples.js";

test("thẻ dùng nhãn ngắn tới hết 35%, chỉ thêm từ đệm khi có", () => {
  for (const scale of [0.04, 0.2, 0.22, 0.35]) assert.equal(cardZoomLevel(scale), "far");
  assert.equal(cardZoomLevel(0.351), "mid");
  assert.equal(cardZoomLevel(0.7), "near");
  assert.equal(cardMiddleName("  Nguyễn  Thị Ngọc   Anh "), "Ngọc");
  assert.equal(cardMiddleName("Nguyễn Văn Nam"), "Văn");
  assert.equal(cardMiddleName("Trần Mai"), "");
  assert.equal(cardMiddleName("An"), "");
});

for (const cardOrientation of ["horizontal", "vertical"]) {
  test(`ba vợ, con duy nhất của vợ ba nối từ giữa đúng cặp vào mép trên thẻ con (${cardOrientation})`, () => {
    const { people, families, childRows } = buildSample("manyWives");
    const layout = treeSceneApi.layout(people, families, childRows);
    const tree = treeSceneApi.buildDisplayTree(layout.people, families, childRows, { cardOrientation });
    const lines = treeSceneApi.buildDisplayTreeLines(tree, families, childRows, {}, { controls: false });
    const family = families.find((item) => item.wife_rank === 3);
    const [row] = childRows.filter((item) => item.family_id === family.id);
    const child = tree.nodeByPersonId.get(row.person_id);
    const pair = [family.father_id, family.mother_id];
    const [fatherX, motherX] = pair.map((id) => centerX(tree.nodeByPersonId.get(id)));
    const midX = (fatherX + motherX) / 2;
    const unionY = bottomY(tree.unionAnchors.get(family.id));
    const edge = (suffix) => lines.find((line) => line.id === `display-family-${family.id}-${suffix}`);
    const bus = edge("bus");
    assert.ok(bus && bus.y >= unionY + UNION_CONNECTOR_STEP);
    assert.ok(bus.y < lines.find((line) => line.id === "display-family-1-bus").y);
    assert.equal(edge("parent").d, `M ${midX} ${unionY} L ${midX} ${unionY} L ${midX} ${bus.y}`);
    const branch = edge(`child-${child.id}`);
    assert.deepEqual(branch.relatedPersonIds, [...pair, row.person_id]);
    assert.equal(branch.d, `M ${centerX(child)} ${bus.y} L ${centerX(child)} ${child.y} L ${centerX(child)} ${child.y}`);
  });
}

test("vẫn tôn trọng trục đã chỉnh tay và con nằm cạnh cha mẹ", () => {
  const parent = { x: 0, y: 0, width: 240, height: 100 };
  const child = { ...parent, x: 900 };
  assert.equal(resolveRouteAxis({}, parent, [child]), "vertical");
  assert.equal(resolveRouteAxis({ axis: "vertical" }, parent, [{ ...child, y: 220 }]), "vertical");
});
