import test from "node:test";
import assert from "node:assert/strict";
import {
  buildUnionModel, isAdoptiveChildType, isEndedUnion, isStepChildType,
} from "../src/features/tree/model/unions.js";

test("nhiều vợ xếp xen kẽ theo hạng, người không có liên kết giữ cụm riêng", () => {
  const people = [{ id: 1, gender: 1 }, { id: 2 }, { id: 3 }, { id: 4 }, { id: 5 }];
  const families = [3, 1, 2].map((rank) => ({ id: rank, father_id: 1, mother_id: rank + 1, wife_rank: rank }));
  const model = buildUnionModel(people, families);
  assert.deepEqual(model.spouseIdsOf("1"), [2, 3, 4]);
  assert.deepEqual(model.clusterByPersonId.get(1).memberIds, [3, 1, 2, 4]);
  assert.deepEqual(model.clusterByPersonId.get(5).memberIds, [5]);
  assert.equal(model.clusters.length, 2);
  assert.equal(model.clusterByPersonId.get(2).exclusiveCouple, false);
});

test("cặp có cả hai nhà trong cây chỉ có một vị trí chính theo dòng cha hoặc mẹ", () => {
  const people = [{ id: 1, gender: 1 }, { id: 2, gender: 2 }, { id: 3 }, { id: 4 }];
  const families = [{ id: 10, father_id: 1, mother_id: 2 }, { id: 11, father_id: 3 }, { id: 12, mother_id: 4 }];
  const rows = [{ family_id: 11, person_id: 1 }, { family_id: 12, person_id: 2 }];
  const paternal = buildUnionModel(people, families, rows);
  const maternal = buildUnionModel(people, families, rows, { lineage: "matrilineal" });
  assert.equal(paternal.isHomeLink(11, 1), true);
  assert.equal(paternal.isHomeLink(12, 2), false);
  assert.equal(maternal.isHomeLink(11, 1), false);
  assert.equal(maternal.isHomeLink(12, 2), true);
  assert.equal(maternal.clusterByPersonId.get(1).exclusiveCouple, true);
});

test("con thừa tự có dòng chính riêng, không nhân đôi thẻ khi lặp dòng con", () => {
  const people = [{ id: 1 }, { id: 2 }, { id: 3 }];
  const families = [{ id: 10, father_id: 1 }, { id: 11, mother_id: 2 }];
  const biological = { family_id: 10, person_id: 3 };
  const heir = { family_id: 11, person_id: 3, child_type: "heir", is_primary_lineage: "1" };
  const model = buildUnionModel(people, families, [biological, heir, heir, { family_id: 99, person_id: 3 }]);
  assert.equal(model.linksByPerson.get(3).length, 2);
  assert.equal(model.isHomeLink(10, 3), false);
  assert.equal(model.isHomeLink(11, 3), true);
  assert.equal(isAdoptiveChildType(model.primaryLinkOf(3).childType), true);
});

test("phân biệt liên kết kế với nuôi và quan hệ đã kết thúc", () => {
  assert.equal(isAdoptiveChildType("STEP"), false);
  assert.equal(isStepChildType("STEP"), true);
  assert.equal(isEndedUnion({ relationship_status: "divorced" }), true);
  assert.equal(isEndedUnion({ relationship_status: "active" }), false);
  assert.deepEqual(buildUnionModel().clusters, []);
});
