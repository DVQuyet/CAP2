import test from "node:test";
import assert from "node:assert/strict";
import { buildUnionAnchors } from "../src/features/tree/model/scene/anchors.js";
import { buildDisplayTree } from "../src/features/tree/model/scene/displayTree.js";
import { centerX, bottomY } from "../src/features/tree/model/geometry.js";

const family = { id: 10, father_id: 1, mother_id: 2 };
const card = (id, x) => ({ id, x, y: 20, width: 100, height: 60, personIds: [id] });

function anchors(nodes, packed = false) {
  return buildUnionAnchors({
    nodes,
    nodeByPersonId: new Map(nodes.map((node) => [node.id, node])),
    nodeByFamilyId: new Map(),
    model: { familiesById: new Map([[10, { ...family, relationship_status: "divorced" }]]) },
  }, { packed });
}

test("thẻ kề nhau nối từ mép đến mép dù người mẹ ở bên trái", () => {
  const { unionConnectors, unionAnchors } = anchors([card(1, 180), card(2, 0)]);
  const anchor = unionAnchors.get(10);
  assert.deepEqual([anchor.gapLeft, anchor.gapRight], [100, 180]);
  assert.equal(centerX(anchor), 140);
  assert.equal(anchor.stemTop, 50);
  assert.equal(unionConnectors[0].ended, true);
  assert.equal(unionConnectors[0].d, "M 100 50 L 180 50");
});

test("thẻ chen giữa hoặc xếp hàng để xuất ảnh thì đường nối đi dưới thẻ", () => {
  const outer = [card(1, 0), card(2, 300)];
  for (const result of [anchors([...outer, card(3, 150)]), anchors(outer, true)]) {
    const anchor = result.unionAnchors.get(10);
    assert.ok(bottomY(anchor) > bottomY(outer[0]));
    assert.equal(centerX(anchor), 200);
    assert.equal(result.unionConnectors.length, 1);
  }
});

test("con riêng trong thẻ đôi ngang nối về nửa của đúng cha hoặc mẹ", () => {
  const tree = buildDisplayTree([{ id: 1 }, { id: 2 }], [family, { id: 11, father_id: 1 }, { id: 12, mother_id: 2 }]);
  const couple = tree.nodeByFamilyId.get(10);
  const father = tree.unionAnchors.get(11);
  const mother = tree.unionAnchors.get(12);
  assert.equal(father.x, couple.x);
  assert.equal(father.width, couple.width / 2);
  assert.equal(mother.x, couple.x + couple.width / 2);
  assert.deepEqual(mother.personIds, [2]);
  assert.equal(tree.unionConnectors.length, 0);
});
