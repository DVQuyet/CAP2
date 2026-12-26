import test from "node:test";
import assert from "node:assert/strict";
import { buildBook, branchRootOptions } from "../src/features/genealogy-book/bookModel.js";

const people = [
  { id: "1", surname: "Đinh", first_name: "Hòa", generation: "1", is_living: 0 },
  { id: 2, display_name: "Ánh", generation: 2, is_living: 1 },
  { id: "3", display_name: "Bình", generation: 2 },
  { id: 4, display_name: "Cường", generation: 3, is_living: 1 },
];
const families = [{ id: 10, father_id: 1 }, { id: "11", father_id: 2, mother_id: "3" }];
const children = [{ family_id: "10", person_id: 2 }, { family_id: 11, person_id: "4" }];

test("chu trình quay về gốc và liên kết con lặp không nhân đôi mục lục", () => {
  const book = buildBook({
    people, families, children: [...children, children[0], { family_id: 11, person_id: 1 }],
  }, { rootId: "1" });
  assert.deepEqual(book.index.map(p => p.id).sort(), [1, 2, 3, 4]);
  assert.deepEqual(book.generations[0].people[0].children, ["Ánh"]);
  assert.deepEqual(book.generations[2].people[0].parents, ["Ánh", "Bình"]);
});

test("nhánh chỉ mở rộng một bước qua hôn nhân, không kéo theo con riêng", () => {
  const book = buildBook({
    people,
    families: [...families, { id: 12, mother_id: 3 }],
    children: [children[0], { family_id: 12, person_id: 4 }],
  }, { rootId: 1 });
  assert.deepEqual(book.index.map(p => p.id).sort(), [1, 2, 3]);
});

test("lọc người sống vẫn đi qua gốc đã mất và giữ tên quan hệ", () => {
  const book = buildBook({ people, families, children }, { rootId: 1, livingOnly: true });
  assert.deepEqual(book.stats, { people: 2, generations: 2, living: 2, deceased: 0 });
  assert.deepEqual(book.generations[0].people[0].parents, ["Đinh Hòa"]);
  assert.deepEqual(book.generations[0].people[0].spouses, ["Bình"]);
});

test("liên kết thiếu gia đình hoặc thiếu mã con không tạo thêm gốc", () => {
  const links = [...children, { family_id: 99, person_id: 1 }, { family_id: 12, person_id: null }];
  const roots = branchRootOptions([...people, null], [...families, { id: 12, father_id: 4 }], links);
  assert.deepEqual(roots.map(r => r.id), [1, 2, 3]);
});
