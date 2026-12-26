import test from "node:test";
import assert from "node:assert/strict";
import { computeGenerations } from "../src/features/tree/utils/tree-editor/treeCollapse.js";
import { buildFamilyIndexes } from "../src/features/tree/utils/treeFilter.js";

test("người ngoài họ không có cha mẹ trên cây theo đời vợ chồng, con xuống thêm một đời", () => {
  const people = [4, 5, 3, 1, 2].map((id) => ({ id }));
  const families = [{ id: 10, father_id: 1, mother_id: 2 }, { id: 11, father_id: 3, mother_id: 4 }];
  const rows = [{ family_id: 10, person_id: 3 }, { family_id: 11, person_id: 5 }];
  const generations = computeGenerations(buildFamilyIndexes(people, families, rows));
  assert.deepEqual([1, 2, 3, 4, 5].map((id) => generations.get(id)), [0, 0, 1, 1, 2]);
});

test("nhiều liên kết cha mẹ thì lấy đời lớn nhất, không phụ thuộc thứ tự liên kết", () => {
  const people = [1, 2, 3].map((id) => ({ id }));
  const families = [{ id: 10, father_id: 1 }, { id: 11, mother_id: 2 }];
  const rows = [
    { family_id: 10, person_id: 2 },
    { family_id: 10, person_id: 3 },
    { family_id: 11, person_id: 3, child_type: "adopted" },
  ];
  for (const links of [rows, rows.toReversed()]) {
    assert.equal(computeGenerations(buildFamilyIndexes(people, families, links)).get(3), 2);
  }
});

test("cha mẹ ngoài dữ liệu không tạo thêm đời, danh sách rỗng không có gốc", () => {
  const indexes = buildFamilyIndexes([{ id: 1 }], [{ id: 10, father_id: 99 }], [{ family_id: 10, person_id: 1 }]);
  assert.deepEqual(computeGenerations(indexes), new Map([[1, 0]]));
  assert.deepEqual(computeGenerations(buildFamilyIndexes()), new Map());
});
