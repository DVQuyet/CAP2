import test from "node:test";
import assert from "node:assert/strict";
import { buildExportScene, EXPORT_SCOPE } from "../src/features/tree/model/export/scope.js";
import { DEFAULT_TREE_EXPORT_OPTIONS } from "../src/features/tree/utils/tree-editor/treeExportConfig.js";
import { buildPageSvg, composeExportPage } from "../src/features/tree/utils/tree-editor/treeExportSvg.js";

async function exportPerson(is_living, death_date = null) {
  const people = [{ id: 1, display_name: "An", birth_date: "1930-02-10", is_living, death_date }];
  const scene = buildExportScene({ people, scope: EXPORT_SCOPE.ALL });
  const options = DEFAULT_TREE_EXPORT_OPTIONS;
  const t = (key) => key;
  const measure = (font, text) => text.length * 8;
  const measureCtx = { measureText: (text) => ({ width: measure(null, text) }) };
  const layout = composeExportPage({ scene, options, t, measure });
  return buildPageSvg(layout, { options, t, measureCtx });
}

test("ảnh cây không ghi đã mất khi hồ sơ chưa rõ tình trạng sống", async () => {
  assert.doesNotMatch(await exportPerson(null), /tree\.card\.deceased/);
  assert.match(await exportPerson(0), /tree\.card\.deceased/);
  assert.match(await exportPerson(null, "2005-08-20"), /tree\.card\.deceased/);
});
