import test from "node:test";
import assert from "node:assert/strict";
import { mount, stubModule } from "./helpers.reactHarness.js";
import * as layout from "../src/features/tree/model/layout/compactLayout.js";

let runs = 0;
stubModule("features/tree/model/layout/compactLayout.js", {
  ...layout,
  compactVisible(...args) {
    runs++;
    return layout.compactVisible(...args);
  },
});
const { useCompactLayout } = await import("../src/features/tree/hooks/useCompactLayout.js");

test("gập lại cùng nhánh dùng lại độ dời, đổi nhánh hoặc dữ liệu thì tính mới", () => {
  const people = [1, 2, 3, 4].map((id) => ({ id, generation: 1, tree_x: id * 10000, tree_y: 0 }));
  const canonicalTree = { families: [], childRows: [] };
  const editor = { loadedPeople: people, autoLayout: { people }, canonicalTree };
  const visible = { people: people.slice(0, 2) };
  const view = mount(() => useCompactLayout(editor, visible, {}));
  const folded = view.result.people;
  assert.notDeepEqual(folded, visible.people);
  visible.people = people;
  view.rerender();
  assert.equal(view.result.people, people);
  visible.people = people.slice(0, 2);
  view.rerender();
  assert.deepEqual(view.result.people, folded);
  assert.equal(runs, 1);

  visible.people = [{ ...people[0], tree_x: people[0].tree_x + 50 }, people[1]];
  view.rerender();
  assert.equal(view.result.people[0].tree_x, folded[0].tree_x + 50);
  assert.equal(runs, 1);
  visible.people = people.slice(1, 3);
  view.rerender();
  assert.equal(runs, 2);
  canonicalTree.childRows = [];
  view.rerender();
  canonicalTree.families = [];
  view.rerender();
  editor.autoLayout.people = people.slice();
  view.rerender();
  assert.equal(runs, 5);
  view.unmount();
});
