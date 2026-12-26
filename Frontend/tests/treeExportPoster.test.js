// Chia cây ra nhiều tờ để ghép: đường cắt, tờ trống, tiêu đề, mép dán, sơ đồ ghép.
import test from "node:test";
import assert from "node:assert/strict";
import { computeContentBounds } from "../src/features/tree/model/export/exportMath.js";
import { ORIENTATION, PAPER, PT_PER_PX } from "../src/features/tree/model/export/paper.js";
import { chooseCuts } from "../src/features/tree/model/export/posterCuts.js";
import { posterMap } from "../src/features/tree/model/export/posterMap.js";
import { MAX_POSTER_SHEETS, lineBoxes, planPoster, posterSizeCm, sheetNeighbours } from "../src/features/tree/model/export/posterPlan.js";
import { EXPORT_SCOPE, buildExportScene } from "../src/features/tree/model/export/scope.js";
import { layoutTree } from "../src/features/tree/model/layout/autoLayout.js";
import { DEFAULT_TREE_EXPORT_OPTIONS } from "../src/features/tree/utils/tree-editor/treeExportConfig.js";
import { guideSheetSvg, posterSheetSvg } from "../src/features/tree/utils/tree-editor/treeExportPoster.js";
import { composePoster } from "../src/features/tree/utils/tree-editor/treeExportSvg.js";
import { buildSample } from "./fixtures/treeSamples.js";

function sceneOf(name) {
  const sample = buildSample(name);
  const auto = layoutTree(sample.people, sample.families, sample.childRows);
  return buildExportScene({ people: auto.people, families: sample.families, childRows: sample.childRows, references: auto.references, scope: EXPORT_SCOPE.ALL });
}

const big = sceneOf("random500");
const boundsOf = ({ nodes, lines }) => computeContentBounds(nodes, lines.map((line) => line.d), 4);
const header = { width: 340, height: 94 };
const plan = (extra = {}) => planPoster({ nodes: big.nodes, lines: big.lines, bounds: boundsOf(big), header, nameSize: 15, ...extra });

test("cuts go through the gaps between cards and every piece fits a sheet", () => {
  // 20 thẻ rộng 240 cách nhau 60.
  const spans = Array.from({ length: 20 }, (_, index) => ({ from: index * 300, to: index * 300 + 240 }));
  const { cuts, crossed } = chooseCuts({ start: 0, end: 5940, reach: 1000, lastReach: 1050, spans });
  assert.equal(crossed, 0);
  assert.equal(cuts[0], 0);
  assert.equal(cuts.at(-1), 5940);
  cuts.slice(1).forEach((cut, index) => assert.ok(cut - cuts[index] <= 1050 && cut > cuts[index]));
  cuts.slice(1, -1).forEach((cut) => assert.ok(spans.every(({ from, to }) => cut <= from || cut >= to), `cắt thẻ tại ${cut}`));
  // Mỗi tờ chứa trọn 3 thẻ, không thể ít tờ hơn.
  assert.equal(cuts.length - 1, 7);
});

test("a cut that cannot avoid cards is counted, and one sheet is enough for a small tree", () => {
  const wall = [{ from: 0, to: 5000 }];
  const { cuts, crossed } = chooseCuts({ start: 0, end: 5000, reach: 1000, spans: wall });
  assert.equal(cuts.length - 1, 5);
  assert.equal(crossed, 4);
  assert.deepEqual(chooseCuts({ start: 10, end: 900, reach: 800, lastReach: 900 }), { cuts: [10, 900], crossed: 0 });
});

test("every card is on a sheet, no sheet is empty and nothing is larger than the paper", () => {
  [PAPER.A4, PAPER.A3, PAPER.A2].forEach((paper) => {
    const poster = plan({ paper });
    const { area, scale, sheets, overlap } = poster;
    const hits = (sheet, box) => box.x < sheet.x1 && box.x + box.width > sheet.x0 && box.y < sheet.y1 && box.y + box.height > sheet.y0;
    big.nodes.forEach((node) => assert.ok(sheets.some((sheet) => hits(sheet, node))));
    sheets.forEach((sheet) => {
      const near = sheetNeighbours(sheet, sheets);
      assert.ok((sheet.x1 - sheet.x0) * scale + (near.right ? overlap : 0) <= area.width + 0.01);
      assert.ok((sheet.y1 - sheet.y0) * scale + (near.bottom ? overlap : 0) <= area.height + 0.01);
    });
    assert.deepEqual(sheets.map((sheet) => sheet.number), sheets.map((_, index) => index + 1));
    // Hàng giấy cắt giữa hai đời; cắt dọc chỉ trúng vài thẻ.
    assert.ok(poster.crossed <= big.nodes.length * 0.05, `${paper}: ${poster.crossed}`);
    const boxes = [...big.nodes, ...lineBoxes(big.lines), { x: poster.title.x - poster.title.width / 2, y: poster.title.y, width: poster.title.width, height: poster.title.height }];
    sheets.forEach((sheet) => assert.ok(boxes.some((box) => hits(sheet, box)), `tờ ${sheet.number} trống`));
  });
  const apart = [0, 20000].map((x) => ({ x, y: 0, width: 240, height: 100 }));
  assert.equal(planPoster({ nodes: apart, lines: [], bounds: { x: 0, y: 0, width: 20240, height: 100 }, nameSize: 15 }).sheets.length, 2);
});

test("names never print smaller than asked, larger text needs more sheets", () => {
  const counts = [6, 8, 10].map((namePt) => {
    const poster = plan({ paper: PAPER.A3, namePt });
    assert.ok(poster.scale * 15 * PT_PER_PX >= namePt - 0.001);
    return poster.sheets.length;
  });
  assert.ok(counts[0] < counts[1] && counts[1] < counts[2], counts.join(","));
});

test("auto orientation weighs the number of sheets against cut cards", () => {
  [PAPER.A4, PAPER.A3].forEach((paper) => {
    const [auto, wide, tall] = [ORIENTATION.AUTO, ORIENTATION.LANDSCAPE, ORIENTATION.PORTRAIT]
      .map((orientation) => plan({ paper, orientation })).map(({ sheets, crossed }) => sheets.length + crossed / 4);
    assert.equal(auto, Math.min(wide, tall));
  });
});

test("title sits in empty space, or above the tree when there is none", () => {
  const poster = plan({ paper: PAPER.A3 });
  const { title } = poster;
  const free = (box) => box.x + box.width <= title.x - title.width / 2 || box.x >= title.x + title.width / 2 || box.y >= title.y + title.height;
  assert.ok(big.nodes.every(free));
  assert.ok(title.y >= poster.frame.y);
  const full = [{ x: 0, y: 0, width: 4000, height: 100 }];
  const above = planPoster({ nodes: full, lines: [], bounds: { x: 0, y: 0, width: 4000, height: 100 }, header, nameSize: 15 });
  assert.ok(above.title.y + above.title.height <= 0);
  assert.ok(above.frame.y <= above.title.y);
});

test("a poster with too many sheets is flagged instead of planned forever", () => {
  const huge = sceneOf("random2000");
  const poster = planPoster({ nodes: huge.nodes, lines: huge.lines, bounds: boundsOf(huge), header, nameSize: 15, paper: PAPER.A4, namePt: 10 });
  assert.ok(poster.sheets.length > MAX_POSTER_SHEETS);
  assert.equal(poster.tooMany, true);
});

test("assembly map shows every sheet once and breaks a long strip into lines", () => {
  const poster = plan();
  const map = posterMap({ poster, nodes: big.nodes, width: 640, height: 260 });
  assert.deepEqual(map.cells.map((cell) => cell.number), poster.sheets.map((sheet) => sheet.number));
  map.cells.forEach((cell) => assert.ok(cell.x >= -0.1 && cell.x + cell.width <= 640.2 && cell.y + cell.height <= 260.2));
  assert.equal(map.cards.match(/M/g).length, big.nodes.length);

  const nodes = Array.from({ length: 200 }, (_, index) => ({ x: index * 300, y: 0, width: 240, height: 100 }));
  const strip = planPoster({ nodes, lines: [], bounds: { x: 0, y: 0, width: 59940, height: 100 }, nameSize: 15 });
  const lines = new Set(posterMap({ poster: strip, nodes, width: 640, height: 260 }).cells.map((cell) => cell.y));
  assert.ok(lines.size > 1);
});

const t = (key, params) => (params ? `${key}:${Object.values(params).join(",")}` : key);
const measureCtx = { font: "", measureText: (text) => ({ width: String(text).length * 8 }) };

test("each sheet draws its own cards, glue flap and number; the guide lists the steps", async () => {
  const options = { ...DEFAULT_TREE_EXPORT_OPTIONS, paper: PAPER.A3, sheets: "many" };
  const layout = composePoster({ scene: big, options, clanName: "Họ <Lê> & \"Trần\"", t, measure: (font, text) => String(text).length * 8 });
  const { poster } = layout;
  const drawing = { options, directIds: new Set(), avatars: new Map(), t, measureCtx, pause: async () => {} };
  const first = poster.sheets.find((sheet) => sheetNeighbours(sheet, poster.sheets).right && sheet.row === 0);
  const { page, body } = await posterSheetSvg(layout, first, drawing);
  assert.equal(page.widthMm * page.heightMm, 420 * 297);
  assert.match(body, new RegExp(`glueSheet:${first.number + 1}<`));
  assert.match(body, new RegExp(`sheetOf:${first.number},${poster.sheets.length}`));
  assert.match(body, /HỌ &lt;LÊ&gt; &amp; &quot;TRẦN&quot;/);
  // Tên của người nằm hẳn ngoài tờ không có trong tờ.
  const far = big.nodes.find((node) => node.type === "single" && node.x > first.x1 + 1000);
  assert.ok(!body.includes(`>${far.person.display_name}<`));
  const guide = guideSheetSvg(layout, drawing);
  ["print", "trim", "glue", "rows", "result"].forEach((step) => assert.ok(guide.includes(`steps.${step}`), step));
  assert.match(guide, new RegExp(`steps.result:${poster.sheets.length}`));
  assert.ok(posterSizeCm(poster).width > 100);
});
