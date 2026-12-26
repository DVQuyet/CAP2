import test from "node:test";
import assert from "node:assert/strict";
import { buildCardNodes, buildTreeGraph, displayNodeIdForCouple } from "../src/features/tree/model/scene/nodes.js";
import { cardMetrics, nodeSize, rowSpacing } from "../src/features/tree/model/scene/cardMetrics.js";
import { buildDisplayTree } from "../src/features/tree/model/scene/displayTree.js";

const family = { id: 10, father_id: 1, mother_id: 2 };

test("thẻ đôi có một định danh, hai chỉ mục người và danh sách con không gồm id thất lạc", () => {
  const people = [{ id: 1 }, { id: 2 }, { id: 3 }, { id: 4 }];
  const rows = [
    { family_id: 10, person_id: 3, sort_order: 2 },
    { family_id: 10, person_id: 99, sort_order: 3 },
    { family_id: 10, person_id: 4, sort_order: 1 },
  ];
  const graph = buildTreeGraph(people, [family], rows);
  const cards = buildCardNodes(graph, { cardOrientation: "horizontal", metrics: cardMetrics(false, "horizontal") });
  const couple = cards.nodeByFamilyId.get(10);
  assert.equal(couple.id, displayNodeIdForCouple(2, 1, 10));
  assert.equal(cards.nodeByPersonId.get(1), couple);
  assert.equal(cards.nodeByPersonId.get(2), couple);
  assert.deepEqual(couple.children.map((child) => child.id), [4, 3]);
  assert.equal(graph.peopleById.get(4).child_order, 1);
  assert.equal(people[3].child_order, undefined);
});

test("liên kết phụ có thẻ tham chiếu riêng, không thay vị trí chính khi xếp hàng xuất ảnh", () => {
  const people = [{ id: 1 }, { id: 2 }, { id: 3, generation: 2 }];
  const families = [{ id: 10, father_id: 1 }, { id: 11, mother_id: 2 }];
  const rows = [{ family_id: 10, person_id: 3 }, { family_id: 11, person_id: 3, child_type: "adopted" }];
  for (const packed of [false, true]) {
    const tree = buildDisplayTree(people, families, rows, { packRows: packed, exportMode: packed });
    const ref = tree.referenceNodes.get("11:3");
    assert.equal(tree.referenceNodes.size, 1);
    assert.equal(ref.childType, "adopted");
    assert.equal(ref.refPersonId, 3);
    assert.deepEqual(ref.personIds, []);
    assert.ok(tree.nodes.includes(ref));
    assert.equal(tree.nodeByPersonId.get(3).type, "single");
  }
});

test("hai ô vợ chồng nằm ngang hoặc xếp dọc, khoảng cách hàng dùng chiều cao đúng chế độ", () => {
  for (const exportMode of [false, true]) {
    for (const orientation of ["horizontal", "vertical"]) {
      const metrics = cardMetrics(exportMode, orientation);
      const couple = nodeSize("couple", exportMode, orientation);
      assert.equal(couple.width, metrics.personSlotWidth * (orientation === "horizontal" ? 2 : 1));
      assert.equal(couple.height, metrics.personSlotHeight * (orientation === "vertical" ? 2 : 1));
      assert.equal(rowSpacing({ exportMode, cardOrientation: orientation }).cardHeight, couple.height);
    }
  }
  assert.equal(nodeSize("single", false, "horizontal").width * 2, nodeSize("couple", false, "horizontal").width);
});
