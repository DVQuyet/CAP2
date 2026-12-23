// Người nhiều vợ: đường hôn nhân và thanh ngang xuống con của từng cuộc hôn nhân phải tách nhau, không nhánh nào cắt nhánh khác.
import test from "node:test";
import assert from "node:assert/strict";
import { treeSceneApi } from "./fixtures/treeSceneApi.js";

function manyWives(childCounts) {
  const people = [{ id: 1, display_name: "Chồng", gender: 1, generation: 1 }];
  const families = [];
  const childRows = [];
  childCounts.forEach((count, index) => {
    const mother = { id: people.length + 1, display_name: `Vợ ${index + 1}`, gender: 2, generation: 1 };
    people.push(mother);
    const family = { id: index + 1, father_id: 1, mother_id: mother.id, wife_rank: index + 1, relationship_status: "active", union_type: "marriage" };
    families.push(family);
    for (let order = 1; order <= count; order += 1) {
      const child = { id: people.length + 1, display_name: `Con ${index + 1}.${order}`, gender: 1, generation: 2 };
      people.push(child);
      childRows.push({ family_id: family.id, person_id: child.id, sort_order: order, child_type: "biological" });
    }
  });
  return { people, families, childRows };
}

function segmentsOf(line) {
  const numbers = line.d.replace(/Q (\S+) (\S+) \S+ \S+/g, "L $1 $2").match(/-?\d+(\.\d+)?/g).map(Number);
  const points = [];
  for (let i = 0; i < numbers.length; i += 2) points.push([numbers[i], numbers[i + 1]]);
  return points.slice(1).map((end, i) => ({ familyId: line.familyId, type: line.type, from: points[i], to: end }))
    .filter(({ from, to }) => from[0] !== to[0] || from[1] !== to[1]);
}

const spread = (a, b) => [Math.min(a, b), Math.max(a, b)];

function drawLines(childCounts, cardOrientation) {
  const { people, families, childRows } = manyWives(childCounts);
  const layout = treeSceneApi.layout(people, families, childRows);
  const tree = treeSceneApi.buildDisplayTree(layout.people, families, childRows, { cardOrientation });
  const lines = treeSceneApi.buildDisplayTreeLines(tree, families, childRows, {}, { controls: false });
  const segments = lines.flatMap(segmentsOf);
  return {
    lines,
    horizontal: segments.filter(({ from, to }) => from[1] === to[1]),
    childDrops: segments.filter(({ type, from, to }) => type === "blood" && from[0] === to[0]),
  };
}

for (const cardOrientation of ["horizontal", "vertical"]) {
  for (const childCounts of [[3], [2, 2], [1, 1], [3, 2, 1], [3, 2, 3], [1, 1, 1], [2, 0, 2], [2, 1, 1, 1], [3, 2, 2, 2], [1, 1, 1, 1, 1], [1, 5], [5, 1], [1, 6, 1], [1, 6, 4], [6, 1, 1]]) {
    test(`${childCounts.length} vợ, số con ${childCounts.join("-")} (${cardOrientation}): đường không trùng, không cắt nhau`, () => {
      const { lines, horizontal, childDrops } = drawLines(childCounts, cardOrientation);
      horizontal.forEach((a, index) => horizontal.slice(index + 1).forEach((b) => {
        if (a.familyId === b.familyId) return;
        const [aLeft, aRight] = spread(a.from[0], a.to[0]);
        const [bLeft, bRight] = spread(b.from[0], b.to[0]);
        // Hai đường ngang của hai cuộc hôn nhân chung một đoạn x thì phải cách nhau để phân biệt được.
        if (Math.min(aRight, bRight) - Math.max(aLeft, bLeft) > 1) {
          assert.ok(Math.abs(a.from[1] - b.from[1]) >= 10, `gia đình ${a.familyId} và ${b.familyId} chạy sát nhau: y ${a.from[1]} và ${b.from[1]}`);
        }
      }));
      // Nhánh xuống con chỉ được đi qua đường hôn nhân, không cắt thanh ngang của các con khác mẹ.
      childDrops.forEach((drop) => horizontal.filter((bus) => bus.type === "blood" && bus.familyId !== drop.familyId).forEach((bus) => {
        const [top, bottom] = spread(drop.from[1], drop.to[1]);
        const [left, right] = spread(bus.from[0], bus.to[0]);
        const crosses = drop.from[0] > left && drop.from[0] < right && bus.from[1] > top && bus.from[1] < bottom;
        assert.ok(!crosses, `gia đình ${drop.familyId} cắt thanh ngang của gia đình ${bus.familyId}`);
      }));
      // Thân đường con cái chạm vào đường hôn nhân của chính cặp cha mẹ, không lơ lửng dưới khe giữa hai thẻ.
      lines.filter((line) => line.type === "spouse").forEach((union) => {
        const trunk = lines.find((line) => line.id === `display-family-${union.familyId}-parent`);
        if (!trunk) return;
        const [start] = segmentsOf(trunk);
        const touches = segmentsOf(union).some(({ from, to }) => {
          const [left, right] = spread(from[0], to[0]);
          return from[1] === to[1] && Math.abs(from[1] - start.from[1]) <= 1 && start.from[0] >= left && start.from[0] <= right;
        });
        assert.ok(touches, `gia đình ${union.familyId}: thân không chạm đường hôn nhân`);
      });
    });
  }
}
