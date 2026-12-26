import test from "node:test";
import assert from "node:assert/strict";
import { CARD_WIDTH, SIBLING_GAP } from "../src/features/tree/model/config.js";
import { newPersonPosition } from "../src/features/tree/model/layout/newPersonPosition.js";
import { layoutTree, mergeManualLayout } from "../src/features/tree/model/layout/autoLayout.js";

const saved = [
  { id: 1, gender: 1, generation: 1 }, { id: 2, gender: 2, generation: 1 }, { id: 3, gender: 1, generation: 2 },
];
const families = [{ id: 10, father_id: 1, mother_id: 2 }];
const children = [{ id: 1, family_id: 10, person_id: 3, sort_order: 1 }];
const auto = layoutTree(saved, families, children).people;
const below = (person) => ({ tree_x: person.tree_x, tree_y: person.tree_y + 220 });

test("cây chưa kéo tay: không lưu vị trí, hai con mới không đè lên nhau", () => {
  const position = newPersonPosition({ wanted: below(auto[0]), sourceId: 1, savedPeople: saved, people: auto, autoPeople: auto });
  assert.deepEqual({ ...position }, { tree_x: 0, tree_y: 0 });
  const next = [...saved, { id: 4, gender: 1, generation: 2, ...position }, { id: 5, gender: 2, generation: 2, ...position }];
  const rows = [...children, { id: 2, family_id: 10, person_id: 4, sort_order: 2 }, { id: 3, family_id: 10, person_id: 5, sort_order: 3 }];
  const drawn = mergeManualLayout(next, layoutTree(next, families, rows).people).filter((person) => person.id >= 3);
  const xs = drawn.map((person) => person.tree_x).sort((a, b) => a - b);
  assert.ok(xs[1] - xs[0] >= CARD_WIDTH && xs[2] - xs[1] >= CARD_WIDTH, xs.join(", "));
});

test("người nguồn đã được kéo tay: đặt cạnh người đó và né thẻ đang có", () => {
  const people = auto.map((person) => (person.id === 1 ? { ...person, tree_x: 3000 } : person));
  const args = { sourceId: 1, savedPeople: saved, autoPeople: auto, wanted: below(people[0]) };
  const first = newPersonPosition({ ...args, people });
  assert.deepEqual(first, below(people[0]));
  const second = newPersonPosition({ ...args, people: [...people, { id: 4, ...first }] });
  assert.deepEqual(second, { tree_x: first.tree_x + CARD_WIDTH + SIBLING_GAP, tree_y: first.tree_y });
});

test("bố cục đã lưu ở máy chủ thì giữ kiểu đặt cạnh; người thêm độc lập để cây tự xếp", () => {
  const people = auto.map((person) => ({ ...person }));
  const position = newPersonPosition({ wanted: { tree_x: 5000, tree_y: 360 }, sourceId: 1, savedPeople: people, people, autoPeople: auto });
  assert.deepEqual(position, { tree_x: 5000, tree_y: 360 });
  assert.equal(newPersonPosition({ wanted: { tree_x: 160, tree_y: 160 }, savedPeople: saved, people: auto, autoPeople: auto }).tree_x, 0);
});
