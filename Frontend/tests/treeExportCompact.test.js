// Bố cục gập theo nhánh. Không ai thiếu, không ai lặp, không gì tràn khỏi tờ giấy.
import test from "node:test";
import assert from "node:assert/strict";
import { childNodes, buildPrintTree, walkPrintTree } from "../src/features/tree/model/export/printTree.js";
import { packRects } from "../src/features/tree/model/export/rectPack.js";
import { PRINT_LAYOUTS, isCompactLayout, wallGrid } from "../src/features/tree/model/export/printSheets.js";
import { printMap } from "../src/features/tree/model/export/printMap.js";
import { splitGenerations } from "../src/features/tree/model/export/foldPlan.js";
import { composePrint } from "../src/features/tree/utils/tree-editor/treeExportPrint.js";
import { printInput, sceneOf } from "./fixtures/printHelpers.js";
import { SAMPLE_NAMES } from "./fixtures/treeSamples.js";

const NAMES = SAMPLE_NAMES.filter((name) => name !== "random2000");
const person = (id, gender, generation, extra = {}) => ({ id, display_name: `Người ${id}`, gender, generation, ...extra });
const idsOf = (people) => people.map(({ id }) => id).sort((a, b) => a - b);
const mainIds = (plan) => plan.blocks.flatMap((block) => block.cards.filter((card) => card.kind === "main").flatMap((card) => card.rows.map((row) => row.person.id))).sort((a, b) => a - b);

test("print layout offers the screen view and folding by branch", () => {
  assert.deepEqual(PRINT_LAYOUTS, ["screen", "fold"]);
  assert.deepEqual(PRINT_LAYOUTS.filter(isCompactLayout), ["fold"]);
});

test("fold: every person has exactly one full card, whatever the paper", () => {
  NAMES.forEach((name) => [["a4", 6], ["a3", 6], ["a4", 10]].forEach(([paper, namePt]) => {
    const scene = sceneOf(name);
    const { plan } = composePrint(printInput(scene, { paper, namePt }));
    assert.deepEqual(mainIds(plan), idsOf(scene.people), `${name} ${paper}`);
  }));
});

test("fold: blocks stay on their sheet, never overlap, cards stay in their block", () => {
  NAMES.forEach((name) => {
    const { plan } = composePrint(printInput(sceneOf(name), { paper: "a4", namePt: 8 }));
    const [width, height] = [plan.area.width / plan.scale + 0.1, plan.area.height / plan.scale + 0.1];
    plan.blocks.forEach((block, index) => {
      assert.ok(block.x >= -0.1 && block.y >= 0 && block.x + block.width <= width && block.y + block.height <= height, `${name} khối ${block.number}`);
      if (block.page === 0) assert.ok(block.y >= plan.titleHeight / plan.scale - 0.1);
      plan.blocks.slice(index + 1).filter((other) => other.page === block.page).forEach((other) => {
        assert.ok(block.x + block.width <= other.x + 0.1 || other.x + other.width <= block.x + 0.1 || block.y + block.height <= other.y + 0.1 || other.y + other.height <= block.y + 0.1, `${name}: ${block.number} đè ${other.number}`);
      });
      block.cards.forEach((card, at) => {
        assert.ok(card.x >= 0 && card.x + card.width <= block.innerWidth + 0.1 && card.y + card.height + block.innerTop <= block.height);
        block.cards.slice(at + 1).forEach((other) => assert.ok(card.x + card.width <= other.x || other.x + other.width <= card.x || card.y + card.height <= other.y || other.y + other.height <= card.y, `${name}: thẻ đè nhau`));
      });
    });
  });
});

test("fold: a card that points elsewhere names the block where that person really is", () => {
  const { plan } = composePrint(printInput(sceneOf("random500")));
  const where = new Map(plan.blocks.flatMap((block) => block.cards.filter((card) => card.kind === "main").flatMap((card) => card.rows.map((row) => [row.person.id, block]))));
  const pointers = plan.blocks.flatMap((block) => block.cards.filter((card) => card.kind !== "main").map((card) => ({ block, card })));
  assert.ok(pointers.some(({ card }) => card.kind === "stub") && pointers.some(({ card }) => card.kind === "ref"));
  pointers.forEach(({ card }) => assert.deepEqual(card.target, { number: where.get(card.person.id).number, sheet: where.get(card.person.id).page + 1 }));
  // Mỗi khối tách ra ghi ngược lại đúng khối cha.
  plan.blocks.filter((block) => block.from).forEach((block) => {
    const parent = plan.blocks.find((item) => item.number === block.from.number);
    assert.ok(parent.cards.some((card) => card.kind === "stub" && card.person.id === block.person.id));
  });
  assert.equal(plan.blocks.filter((block) => !block.from && !block.loose).length, buildPrintTree(sceneOf("random500")).roots.filter((root) => childNodes(root).length).length);
  assert.deepEqual(plan.blocks.map((block) => block.number), plan.blocks.map((_, index) => index + 1));
});

test("fold: 500 people need a handful of sheets and the wall is not a strip", () => {
  const { plan, count } = composePrint(printInput(sceneOf("random500"), { paper: "a3", namePt: 6 }));
  assert.ok(count <= 6, `${count} tờ`);
  assert.ok(plan.namePt >= 6);
  assert.ok(plan.grid.widthCm / plan.grid.heightCm < 2.5 && plan.grid.heightCm / plan.grid.widthCm < 2.5);
  const bigger = composePrint(printInput(sceneOf("random500"), { paper: "a3", namePt: 10 }));
  assert.ok(bigger.count > count && bigger.plan.namePt >= 10);
});

test("fold: splitting from a generation gives each of its families a block", () => {
  const scene = sceneOf("random120");
  const tree = buildPrintTree(scene);
  const generation = splitGenerations(tree)[1];
  const expected = [];
  walkPrintTree(tree.roots, (item) => { if (!item.ref && item.groups.length && item.person.generation === generation) expected.push(item.person.id); });
  const { plan } = composePrint(printInput(scene, { splitGeneration: generation }));
  expected.forEach((id) => assert.ok(plan.blocks.some((block) => block.person?.id === id), `người ${id}`));
  assert.deepEqual(mainIds(plan), idsOf(scene.people));
});

test("children keep their order: across columns, then down each column", () => {
  const people = [person(1, 1, 1), person(2, 2, 1), ...Array.from({ length: 9 }, (_, index) => person(index + 3, 1, 2))];
  const childRows = people.slice(2).map(({ id }) => ({ family_id: 1, person_id: id, sort_order: 12 - id }));
  const scene = { people, families: [{ id: 1, father_id: 1, mother_id: 2 }], childRows };
  const wanted = [11, 10, 9, 8, 7, 6, 5, 4, 3];
  const { plan } = composePrint(printInput(scene));
  const cards = plan.blocks[0].cards.filter((card) => card.person.generation === 2).sort((a, b) => a.x - b.x || a.y - b.y);
  assert.deepEqual(cards.map((card) => card.person.id), wanted);
});

test("spouses share the card in marriage order and children say which marriage", () => {
  const { plan } = composePrint(printInput(sceneOf("manyWives")));
  const founder = plan.blocks[0].cards.find((card) => card.person.id === 1);
  assert.deepEqual(founder.rows.map((row) => row.person.id), [1, 2, 3, 4]);
  assert.deepEqual(founder.rows.slice(1).map((row) => row.metas[0].text), ["vợ 1", "vợ lẽ 2", "vợ 3, đã ly hôn"]);
  assert.equal(plan.blocks[0].labels.filter((label) => label.text.startsWith("Con với")).length, 3);
});

test("adopted, step children and daughters married inside the clan are pointed to, once each", () => {
  const scene = sceneOf("adoptiveAndStep");
  const { plan } = composePrint(printInput(scene));
  const refs = plan.blocks.flatMap((block) => block.cards.filter((card) => card.kind === "ref"));
  assert.ok(refs.some((card) => card.childType === "heir"));
  assert.ok(refs.every((card) => card.target));
  assert.ok(plan.blocks.some((block) => block.lines.some((line) => line.variant === "step")));
  assert.deepEqual(mainIds(plan), idsOf(scene.people));
});

test("circular data, people without relatives and a one-person tree do not hang or lose anyone", () => {
  const loop = {
    people: [person(1, 1, 1), person(2, 1, 2), person(3, 1, 3), person(4, 2, 3)],
    families: [{ id: 1, father_id: 1 }, { id: 2, father_id: 2 }, { id: 3, father_id: 3 }, { id: 4, father_id: 4 }],
    childRows: [{ family_id: 1, person_id: 2 }, { family_id: 2, person_id: 3 }, { family_id: 3, person_id: 1 }, { family_id: 4, person_id: 4 }],
  };
  [loop, { people: [person(7, 2, 1)], families: [], childRows: [] }, sceneOf("noFamilies")].forEach((scene) => {
    assert.deepEqual(mainIds(composePrint(printInput(scene)).plan), idsOf(scene.people));
  });
});

test("one family too large for the paper shrinks the print instead of dropping people", () => {
  const people = [person(1, 1, 1), person(2, 2, 1), ...Array.from({ length: 120 }, (_, index) => person(index + 3, 1, 2))];
  const scene = { people, families: [{ id: 1, father_id: 1, mother_id: 2 }], childRows: people.slice(2).map(({ id }) => ({ family_id: 1, person_id: id, sort_order: id })) };
  const { plan } = composePrint(printInput(scene, { paper: "a4", namePt: 10 }));
  assert.ok(plan.namePt < 10);
  assert.deepEqual(mainIds(plan), idsOf(people));
  plan.blocks.forEach((block) => assert.ok((block.x + block.width) * plan.scale <= plan.area.width + 1 && (block.y + block.height) * plan.scale <= plan.area.height + 1));
});

test("packing: no overlap, order kept within the look-back window", () => {
  const items = Array.from({ length: 40 }, (_, index) => ({ width: 100 + ((index * 37) % 180), height: 80 + ((index * 53) % 240) }));
  const { pages, spots } = packRects(items, { width: 500, height: 600, gap: 10, firstTop: 100, lookBack: 1 });
  let newest = 0;
  spots.forEach((spot, index) => {
    assert.ok(spot.x + items[index].width <= 500.1 && spot.y + items[index].height <= 600.1 && (spot.page || spot.y >= 100));
    assert.ok(spot.page >= newest - 1);
    newest = Math.max(newest, spot.page);
    spots.slice(index + 1).forEach((other, offset) => {
      const next = items[index + 1 + offset];
      if (other.page !== spot.page) return;
      assert.ok(spot.x + items[index].width + 10 <= other.x + 0.1 || other.x + next.width + 10 <= spot.x + 0.1 || spot.y + items[index].height + 10 <= other.y + 0.1 || other.y + next.height + 10 <= spot.y + 0.1);
    });
  });
  assert.equal(pages, newest + 1);
});

test("wall grid and preview map cover every sheet", () => {
  const page = { width: 1123, height: 794, widthMm: 297, heightMm: 210 };
  [1, 2, 5, 9, 26].forEach((count) => {
    const grid = wallGrid(count, page);
    assert.ok(grid.columns * grid.rows >= count && grid.columns * (grid.rows - 1) < count);
  });
  const print = composePrint(printInput(sceneOf("random500"), { paper: "a4" }));
  const map = printMap(print, 640, 260);
  assert.equal(map.cells.length, print.count);
  assert.ok(map.width <= 640.5 && map.height <= 260.5 && map.marks.length > 100);
});

test("fold: a continued block never sits on a sheet before the block that points to it", () => {
  const cases = [...NAMES.flatMap((name) => [["a4", 6], ["a4", 8], ["a4", 10], ["a3", 6]].map((paper) => [name, ...paper])), ["random2000", "a3", 6], ["random2000", "a2", 6]];
  let continued = 0;
  cases.forEach(([name, paper, namePt]) => {
    const scene = sceneOf(name);
    const { plan } = composePrint(printInput(scene, { paper, namePt }));
    plan.blocks.filter((block) => block.from).forEach((block) => {
      continued += 1;
      assert.ok(block.page + 1 >= block.from.sheet, `${name} ${paper} ${namePt}pt: khối ${block.number} (tờ ${block.page + 1}) đứng trước khối ${block.from.number} (tờ ${block.from.sheet})`);
    });
    // Giữ thứ tự tờ không được làm mất hay lặp người nào.
    assert.deepEqual(mainIds(plan), idsOf(scene.people), `${name} ${paper} ${namePt}pt`);
  });
  assert.ok(continued > 100, `${continued} khối tách`);
});

test("fold: keeping continued blocks after their source still fits 500 people in a handful of sheets", () => {
  assert.ok(composePrint(printInput(sceneOf("random500"), { paper: "a3", namePt: 6 })).count <= 6);
  // Số tờ trước khi có ràng buộc thứ tự (đo ngày 26/12): không được tốn hơn một tờ so với lúc đó.
  [["a4", 6, 5], ["a4", 8, 7], ["a4", 10, 12], ["a3", 6, 3], ["a3", 10, 6]].forEach(([paper, namePt, before]) => {
    const { count } = composePrint(printInput(sceneOf("random500"), { paper, namePt }));
    assert.ok(count <= before + 1, `${paper} ${namePt}pt: ${count} tờ, trước ${before}`);
  });
});

test("packing: an item told to follow another never lands on an earlier sheet than it", () => {
  const items = Array.from({ length: 40 }, (_, index) => ({ width: 100 + ((index * 37) % 180), height: 80 + ((index * 53) % 240) }));
  const after = items.map((_, index) => (index % 3 ? Math.floor(index / 2) : -1));
  const paper = { width: 500, height: 600, gap: 10, firstTop: 100 };
  const free = packRects(items, paper);
  assert.ok(free.spots.some((spot, index) => after[index] >= 0 && spot.page < free.spots[after[index]].page), "mẫu thử phải có ca lùi tờ khi chưa ràng buộc");
  [1, Infinity].forEach((lookBack) => {
    const { pages, spots } = packRects(items, { ...paper, lookBack, after });
    assert.equal(spots.length, items.length);
    spots.forEach((spot, index) => {
      if (after[index] >= 0) assert.ok(spot.page >= spots[after[index]].page, `hình ${index}`);
      assert.ok(spot.x + items[index].width <= 500.1 && spot.y + items[index].height <= 600.1 && (spot.page || spot.y >= 100));
      spots.slice(index + 1).forEach((other, offset) => {
        const next = items[index + 1 + offset];
        if (other.page !== spot.page) return;
        assert.ok(spot.x + items[index].width + 10 <= other.x + 0.1 || other.x + next.width + 10 <= spot.x + 0.1 || spot.y + items[index].height + 10 <= other.y + 0.1 || other.y + next.height + 10 <= spot.y + 0.1);
      });
    });
    assert.equal(pages, Math.max(...spots.map((spot) => spot.page)) + 1);
  });
  // Không truyền after thì kết quả như cũ.
  assert.deepEqual(packRects(items, { ...paper, after: null }), free);
});
