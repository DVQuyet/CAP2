import test from "node:test";
import assert from "node:assert/strict";
import { canCompact, compactVisible, routeShiftX, shiftLineRoutes, shiftPeople } from "../src/features/tree/model/layout/compactLayout.js";
import { layoutTree, mergeManualLayout } from "../src/features/tree/model/layout/autoLayout.js";
import { buildDisplayTree } from "../src/features/tree/model/scene/displayTree.js";
import { computeDefaultCollapseState, DEFAULT_VISIBLE_LIMIT } from "../src/features/tree/utils/tree-editor/treeCollapse.js";
import { filterTreeData, getHiddenDescendantIds } from "../src/features/tree/utils/treeFilter.js";

// Mỗi cặp 3 con, người con nào cũng lập gia đình, tới đủ `total` người.
function bigClan(total) {
  const people = [{ id: 1, gender: 1, generation: 1, display_name: "P1" }];
  const families = [];
  const childRows = [];
  for (let queue = [1]; people.length < total; queue = queue.slice(1)) {
    const parent = people[queue[0] - 1];
    const spouse = { id: people.length + 1, gender: 3 - parent.gender, generation: parent.generation, display_name: "V" };
    people.push(spouse);
    const [father, mother] = parent.gender === 1 ? [parent, spouse] : [spouse, parent];
    families.push({ id: families.length + 1, father_id: father.id, mother_id: mother.id });
    for (let index = 0; index < 3 && people.length < total; index += 1) {
      const id = people.length + 1;
      people.push({ id, gender: (index % 2) + 1, generation: parent.generation + 1, display_name: `P${id}` });
      childRows.push({ family_id: families.length, person_id: id, sort_order: index + 1 });
      queue.push(id);
    }
  }
  return { people, families, childRows };
}

function visibleOf(clan, selfId) {
  const { collapsed, hiddenAncestors } = computeDefaultCollapseState({ ...clan, selfId });
  const hidden = getHiddenDescendantIds([...collapsed], clan.people, clan.families, clan.childRows);
  hiddenAncestors.forEach((id) => hidden.add(id));
  return clan.people.map((person) => person.id).filter((id) => !hidden.has(id));
}

const spanOf = (people) => Math.max(...people.map((person) => person.tree_x)) - Math.min(...people.map((person) => person.tree_x));
const pick = (people, ids) => people.filter((person) => ids.includes(person.id));

const clan = bigClan(1500);
const auto = layoutTree(clan.people, clan.families, clan.childRows);

for (const selfId of [null, 1, 700]) {
  test(`cây 1.500 người mở lần đầu (tôi = ${selfId}): phần đang hiện được xếp gọn, không chồng thẻ`, () => {
    const ids = visibleOf(clan, selfId);
    assert.ok(ids.length > 10 && ids.length <= DEFAULT_VISIBLE_LIMIT, `${ids.length} người`);
    if (selfId) assert.ok(ids.includes(selfId) && ids.includes(1));
    const { shifts, references } = compactVisible(ids, auto.people, clan.families, clan.childRows);
    const placed = shiftPeople(pick(auto.people, ids), shifts);
    assert.ok(spanOf(pick(auto.people, ids)) > 40000, "trước đây trải rất rộng");
    assert.ok(spanOf(placed) < 6000, `còn ${spanOf(placed)} px`);
    placed.forEach((person) => assert.equal(person.tree_y, auto.people.find((item) => item.id === person.id).tree_y));
    const visible = filterTreeData(placed, clan.families, clan.childRows, new Set(ids));
    const { nodes } = buildDisplayTree(visible.people, visible.families, visible.childRows, { referencePlacements: references });
    nodes.forEach((a, index) => nodes.slice(index + 1).forEach((b) => {
      assert.ok(a.y !== b.y || a.x + a.width <= b.x || b.x + b.width <= a.x, `${a.id} chồng ${b.id}`);
    }));
  });
}

test("cả cây đang hiện hoặc chưa có ai: dùng thẳng vị trí cả cây", () => {
  assert.equal(compactVisible(clan.people.map((person) => person.id), auto.people, clan.families, clan.childRows), null);
  assert.equal(compactVisible([], auto.people, clan.families, clan.childRows), null);
});

test("cây nhỏ xếp lại không hẹp đi đáng kể: giữ vị trí cả cây", () => {
  const small = bigClan(14);
  const placed = layoutTree(small.people, small.families, small.childRows);
  const ids = small.people.map((person) => person.id).filter((id) => id > 2);
  assert.equal(compactVisible(ids, placed.people, small.families, small.childRows), null);
});

test("thẻ đã kéo tay giữ đúng đoạn lệch người dùng đã kéo", () => {
  const ids = visibleOf(clan, 1);
  const manual = clan.people.map((person) => {
    const own = auto.people.find((item) => item.id === person.id);
    return person.id === 4 ? { ...person, tree_x: own.tree_x + 160, tree_y: own.tree_y + 40 } : person;
  });
  const merged = mergeManualLayout(manual, auto.people);
  assert.equal(canCompact(merged, auto.people), true);
  const { shifts } = compactVisible(ids, auto.people, clan.families, clan.childRows);
  const [before] = shiftPeople(pick(auto.people, [4]), shifts);
  const [after] = shiftPeople(pick(merged, [4]), shifts);
  assert.deepEqual([after.tree_x - before.tree_x, after.tree_y - before.tree_y], [160, 40]);
});

test("cây đã sắp bằng tay thì giữ nguyên bố cục của người dùng", () => {
  const moved = (count, distance) => auto.people.map((person, index) => (index < count ? { ...person, tree_x: person.tree_x + distance } : person));
  assert.equal(canCompact(auto.people, auto.people), true);
  assert.equal(canCompact(moved(150, 200), auto.people), true);
  assert.equal(canCompact(moved(151, 200), auto.people), false);
  assert.equal(canCompact(moved(1, 7000), auto.people), false);
});

test("đường nối kéo tay dời theo cha mẹ hoặc người con; tung độ giữ nguyên", () => {
  const family = { id: 9, father_id: 1, mother_id: 2 };
  const shifts = new Map([[1, { x: -500, y: 0 }], [2, { x: -480, y: 0 }], [3, { x: -900, y: 0 }]]);
  const stored = { 9: { trunkX: 1000, baseY: 300, "childX:couple_3_4": 2000, "childX:ref_9_7": 1500, axis: "horizontal" }, 10: { trunkX: 5 } };
  const shown = shiftLineRoutes(stored, [family], shifts);
  assert.deepEqual(shown, { 9: { trunkX: 500, baseY: 300, "childX:couple_3_4": 1100, "childX:ref_9_7": 1000, axis: "horizontal" }, 10: { trunkX: 5 } });
  for (const key of Object.keys(stored[9]).filter((name) => name !== "axis")) {
    assert.equal(shown[9][key] - routeShiftX(key, family, shifts), stored[9][key], "lưu lại ra đúng số cũ");
  }
});
