// Khổ giấy, giới hạn canvas, chọn nhánh và nội dung in trong ảnh xuất.
import test from "node:test";
import assert from "node:assert/strict";
import { CANVAS_LIMIT_STEPS, decideRasterScale, normalizeExportScale, rasterTiles, startLimitStep } from "../src/features/tree/model/export/canvasLimits.js";
import { ORIENTATION, PAPER, READABLE, nameReadability, planExportPage, suggestPaper } from "../src/features/tree/model/export/paper.js";
import { EXPORT_SCOPE, branchPersonIds, buildExportScene, exportStats } from "../src/features/tree/model/export/scope.js";
import { layoutTree } from "../src/features/tree/model/layout/autoLayout.js";
import { buildPageSvg, composeExportPage, svgDocument } from "../src/features/tree/utils/tree-editor/treeExportSvg.js";
import { legendItems } from "../src/features/tree/utils/tree-editor/treeExportFrame.js";
import { DEFAULT_TREE_EXPORT_OPTIONS } from "../src/features/tree/utils/tree-editor/treeExportConfig.js";
import { buildSample } from "./fixtures/treeSamples.js";

test("scale accepts 1-4 and small pages keep it", () => {
  assert.equal(normalizeExportScale("4"), 4);
  assert.equal(normalizeExportScale(7), 3);
  const info = decideRasterScale({ width: 2000, height: 1500, scale: 3 });
  assert.deepEqual([info.scale, info.limited, info.pixelWidth, info.pixelHeight], [3, false, 6000, 4500]);
});

test("every limit step keeps both side and area, each step is smaller", () => {
  CANVAS_LIMIT_STEPS.forEach((limit, index) => {
    [[56000, 1900], [12000, 12000], [140000, 2100], [900, 90000]].forEach(([width, height]) => {
      const info = decideRasterScale({ width, height, scale: 4, limit });
      assert.equal(info.limited, true);
      assert.ok(Math.max(info.pixelWidth, info.pixelHeight) <= limit.side);
      assert.ok(info.pixelWidth * info.pixelHeight <= limit.area);
    });
    if (index) assert.ok(limit.area < CANVAS_LIMIT_STEPS[index - 1].area && limit.side < CANVAS_LIMIT_STEPS[index - 1].side);
  });
});

test("phones and low-memory machines start at a lower step", () => {
  assert.equal(startLimitStep({}), 0);
  assert.equal(startLimitStep({ deviceMemory: 8 }), 0);
  assert.equal(startLimitStep({ deviceMemory: 4 }), 2);
  assert.equal(startLimitStep({ mobile: true, deviceMemory: 8 }), 2);
});

test("tiles cover the image exactly once", () => {
  const tiles = rasterTiles(10000, 5000, 4096);
  assert.equal(tiles.length, 6);
  assert.equal(tiles.reduce((sum, tile) => sum + tile.width * tile.height, 0), 10000 * 5000);
  assert.deepEqual(tiles.at(-1), { x: 8192, y: 4096, width: 1808, height: 904 });
});

const header = { width: 300, height: 94 };
const footer = { width: 320, height: 24 };

test("paper pages have the real size and the tree stays centred inside the margins", () => {
  [[PAPER.A4, 1123, 794], [PAPER.A3, 1587, 1123], [PAPER.A2, 2245, 1587]].forEach(([paper, width, height]) => {
    [ORIENTATION.LANDSCAPE, ORIENTATION.PORTRAIT].forEach((orientation) => {
      const content = { width: 6000, height: 1200 };
      const plan = planExportPage({ content, paper, orientation, header, footer, frame: true });
      const expected = orientation === ORIENTATION.LANDSCAPE ? [width, height] : [height, width];
      assert.deepEqual([plan.page.width, plan.page.height], expected);
      const treeWidth = content.width * plan.tree.scale;
      assert.ok(plan.tree.x >= plan.margin);
      assert.ok(Math.abs(plan.tree.x * 2 + treeWidth - plan.page.width) < 0.01);
      assert.ok(plan.tree.y > plan.header.y + header.height * plan.header.scale);
      assert.ok(plan.tree.y + content.height * plan.tree.scale < plan.footer.y);
    });
  });
});

test("a tiny tree grows with the paper up to a limit and a long clan name shrinks to the page", () => {
  const tiny = { content: { width: 240, height: 100 }, header: { width: 5000, height: 94 } };
  const scales = [PAPER.A4, PAPER.A3, PAPER.A2].map((paper) => planExportPage({ ...tiny, paper }).tree.scale);
  assert.ok(scales[0] < scales[1] && scales[1] < scales[2]);
  assert.ok(scales[2] <= 4.41);
  assert.equal(planExportPage({ ...tiny, paper: PAPER.A2, fill: false }).tree.scale, 1);
  const plan = planExportPage({ ...tiny, paper: PAPER.A2 });
  assert.ok(5000 * plan.header.scale <= plan.page.width);
});

test("auto orientation follows the tree and spare height is shared around the title", () => {
  const wide = planExportPage({ content: { width: 3000, height: 800 }, paper: PAPER.A3, orientation: ORIENTATION.AUTO, header, footer });
  const tall = planExportPage({ content: { width: 800, height: 3000 }, paper: PAPER.A3, orientation: ORIENTATION.AUTO, header, footer });
  assert.deepEqual([wide.orientation, tall.orientation], [ORIENTATION.LANDSCAPE, ORIENTATION.PORTRAIT]);
  const portrait = planExportPage({ content: { width: 1500, height: 500 }, paper: PAPER.A3, orientation: ORIENTATION.PORTRAIT, header, footer });
  const aboveTitle = portrait.header.y - portrait.margin;
  const underTree = portrait.footer.y - portrait.tree.y - 500 * portrait.tree.scale;
  const between = portrait.tree.y - portrait.header.y - header.height * portrait.header.scale;
  assert.ok(between < aboveTitle && between < underTree && Math.abs(aboveTitle - underTree) < portrait.page.height * 0.1);
});

test("generations spread out to fill a portrait page", () => {
  const auto = layoutTree(tree.people, tree.families, tree.childRows);
  const scene = buildExportScene({ ...tree, people: auto.people, scope: EXPORT_SCOPE.ALL });
  const compose = (fillPage) => composeExportPage({ scene, options: { ...DEFAULT_TREE_EXPORT_OPTIONS, paper: PAPER.A3, orientation: ORIENTATION.PORTRAIT, fillPage }, clanName: "Họ Mẫu", t, measure });
  const [filled, plain] = [compose(true), compose(false)];
  assert.ok(filled.bounds.height > plain.bounds.height);
  assert.deepEqual(filled.nodes.map((node) => node.height), plain.nodes.map((node) => node.height));
  assert.ok(filled.plan.tree.y + filled.bounds.height * filled.plan.tree.scale <= filled.plan.footer.y);
});

test("fit page wraps the tree at 1:1 and widens for a long title", () => {
  const plan = planExportPage({ content: { width: 240, height: 100 }, header: { width: 900, height: 94 } });
  assert.equal(plan.tree.scale, 1);
  assert.ok(plan.page.width >= 900 + plan.margin * 2);
  assert.equal(plan.page.widthMm, null);
});

test("unreadable names are reported and the smallest readable paper is suggested", () => {
  const input = { content: { width: 2400, height: 1100 }, header, footer };
  const a4 = planExportPage({ ...input, paper: PAPER.A4 });
  assert.equal(nameReadability({ plan: a4, nameSize: 15 }).level, READABLE.SMALL);
  assert.deepEqual(suggestPaper(input, 15), { paper: PAPER.A3, orientation: ORIENTATION.LANDSCAPE });
  assert.equal(suggestPaper({ content: { width: 56000, height: 1500 } }, 15), null);
  const fit = planExportPage(input);
  assert.equal(nameReadability({ plan: fit, nameSize: 15, rasterScale: 0.2 }).level, READABLE.TINY);
  assert.equal(nameReadability({ plan: fit, nameSize: 15 }).level, READABLE.OK);
});

// 1+2 -> 3, 5; 3+4 -> 6; 6+7 -> 8. Người 5 là em của 3; 9 là cha của 7 (thông gia).
const person = (id, generation, gender = 1, extra = {}) => ({ id, generation, gender, display_name: `Người ${id}`, ...extra });
const tree = {
  people: [person(1, 1), person(2, 1, 2), person(3, 2), person(4, 2, 2), person(5, 2, 2), person(6, 3), person(7, 3, 2), person(8, 4), person(9, 2)],
  families: [{ id: 1, father_id: 1, mother_id: 2 }, { id: 2, father_id: 3, mother_id: 4 }, { id: 3, father_id: 6, mother_id: 7 }, { id: 4, father_id: 9, mother_id: null }],
  childRows: [{ family_id: 1, person_id: 3 }, { family_id: 1, person_id: 5 }, { family_id: 2, person_id: 6 }, { family_id: 3, person_id: 8 }, { family_id: 4, person_id: 7 }],
};
const ids = (scope, id) => [...branchPersonIds(scope, id, tree)].sort((a, b) => a - b);

test("branch: descendants bring spouses, ancestors are the direct line only", () => {
  assert.deepEqual(ids(EXPORT_SCOPE.DESCENDANTS, 3), [3, 4, 6, 7, 8]);
  assert.deepEqual(ids(EXPORT_SCOPE.ANCESTORS, 6), [1, 2, 3, 4, 6]);
  assert.deepEqual(ids(EXPORT_SCOPE.BOTH, 6), [1, 2, 3, 4, 6, 7, 8]);
  assert.deepEqual(ids(EXPORT_SCOPE.DESCENDANTS, 999), []);
});

test("branch scene draws exactly the chosen people and no dangling line", () => {
  const sample = buildSample("random500");
  const auto = layoutTree(sample.people, sample.families, sample.childRows);
  const source = { people: auto.people, families: sample.families, childRows: sample.childRows, references: auto.references };
  const root = sample.childRows[0].person_id;
  [EXPORT_SCOPE.ALL, EXPORT_SCOPE.DESCENDANTS, EXPORT_SCOPE.ANCESTORS, EXPORT_SCOPE.BOTH].forEach((scope) => {
    const scene = buildExportScene({ ...source, scope, personId: root });
    const wanted = scope === EXPORT_SCOPE.ALL ? new Set(sample.people.map((item) => item.id)) : branchPersonIds(scope, root, source);
    const drawn = new Set(scene.nodes.flatMap((node) => node.personIds));
    assert.deepEqual([...drawn].sort((a, b) => a - b), [...wanted].sort((a, b) => a - b), scope);
    assert.equal(exportStats(scene.people).people, wanted.size);
    assert.ok(scene.lines.every((line) => line.type !== "route-control" && line.relatedPersonIds.every((id) => wanted.has(id))), scope);
  });
});

const t = (key, params) => (params ? `${key}:${Object.values(params).join(",")}` : key);
const measure = (font, text) => text.length * 8;
const measureCtx = { font: "", measureText: (text) => ({ width: text.length * 8 }) };

test("exported page has title, stats and date but never contact details", async () => {
  const secret = { phone: "0905123456", email: "rieng@example.com", address: "12 Đường Kín", note: "ghi chú kín", bio: "tiểu sử kín" };
  const people = tree.people.map((item) => ({ ...item, ...secret }));
  const auto = layoutTree(people, tree.families, tree.childRows);
  const scene = buildExportScene({ ...tree, people: auto.people, scope: EXPORT_SCOPE.ALL });
  const options = { ...DEFAULT_TREE_EXPORT_OPTIONS, scope: EXPORT_SCOPE.ALL, paper: PAPER.A3, includeFrame: true };
  const layout = composeExportPage({ scene, options, clanName: "Họ <Đỗ>", t, measure, date: new Date("2026-12-25T18:00:00Z") });
  let pauses = 0;
  const body = await buildPageSvg(layout, { options, t, measureCtx, pause: async () => { pauses += 1; } });
  const svg = svgDocument(body, { page: layout.plan.page, size: { width: "420mm", height: "297mm" } });
  assert.match(svg, /HỌ &lt;ĐỖ&gt;/);
  assert.match(svg, /caption\.date:26\/12\/2026/);
  assert.match(svg, /caption\.people:9/);
  assert.match(svg, /width="420mm"/);
  Object.values(secret).forEach((value) => assert.ok(!svg.includes(value), value));
  assert.equal(pauses, 0);
});

test("large trees pause while drawing and use flat shadows", async () => {
  const sample = buildSample("random500");
  const auto = layoutTree(sample.people, sample.families, sample.childRows);
  const scene = buildExportScene({ people: auto.people, families: sample.families, childRows: sample.childRows, references: auto.references, scope: EXPORT_SCOPE.ALL });
  const layout = composeExportPage({ scene, options: DEFAULT_TREE_EXPORT_OPTIONS, clanName: "Họ Mẫu", t, measure });
  let pauses = 0;
  const body = await buildPageSvg(layout, { options: DEFAULT_TREE_EXPORT_OPTIONS, t, measureCtx, pause: async () => { pauses += 1; } });
  assert.ok(pauses >= 2);
  assert.doesNotMatch(body, /filter="url\(#sh\)"/);
});

test("legend lists only what the picture contains", () => {
  const palette = { male: "m", female: "f", lineStrong: "l" };
  assert.deepEqual(legendItems({ t, palette, people: [person(1, 1)] }).map((item) => item.label), ["tree.export.legend.male"]);
  const items = legendItems({ t, palette, people: [], lines: [{ variant: "ended" }, { variant: "adoptive" }, { variant: "step" }] });
  assert.deepEqual(items.map((item) => item.label), ["Tree.export.legend.adoptive, tree.export.legend.ended", "Tree.export.legend.step"]);
});
