import test from "node:test";
import assert from "node:assert/strict";
import { mount, stubModule } from "./helpers.reactHarness.js";
import * as filter from "../src/features/tree/utils/treeFilter.js";

let builds = 0;
stubModule("features/tree/utils/treeFilter.js", {
  ...filter,
  buildFamilyIndexes(...args) {
    builds++;
    return filter.buildFamilyIndexes(...args);
  },
});
const { useTreeViewMode } = await import("../src/features/tree/hooks/useTreeViewMode.js");

test("các nút nhánh dùng chung chỉ mục theo bản cây, không dùng lại cha mẹ cũ", () => {
  const data = {
    people: [1, 2, 3, 4].map((id) => ({ id })),
    families: [{ id: 10, father_id: 1, mother_id: 2 }],
    childRows: [{ family_id: 10, person_id: 3 }],
  };
  const view = mount(() => useTreeViewMode(data));
  assert.equal(builds, 0);
  view.result.toggleCollapse(1);
  assert.deepEqual(view.result.visibleData.people.map((p) => p.id), [1, 2, 4]);
  view.result.toggleDescendantBranch(1);
  assert.equal(view.result.visibleData.people.length, 4);
  view.result.toggleAncestorBranch(3);
  assert.deepEqual(view.result.hiddenAncestorIds, new Set([1, 2]));
  view.result.expandPathToPerson(3);
  assert.equal(view.result.hiddenAncestorIds.size, 0);
  assert.equal(builds, 1);

  data.families = [{ id: 10, father_id: 4 }];
  view.rerender();
  view.result.toggleAncestorBranch(3);
  assert.deepEqual(view.result.hiddenAncestorIds, new Set([4]));
  data.childRows = [{ family_id: 10, person_id: 2 }];
  view.rerender();
  view.result.toggleAncestorBranch(2);
  assert.equal(view.result.hiddenAncestorIds.size, 0);
  assert.equal(builds, 3);
  view.unmount();
});
