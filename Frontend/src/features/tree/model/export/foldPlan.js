// Bố cục "gập theo nhánh": cây chia thành các khối, mỗi khối nằm trọn trong một tờ giấy và trỏ qua lại bằng số khối. Hàm thuần.
//
// Làm từ dưới lên: mỗi người cùng con cháu xếp thành một hình; hình to hơn khung cho phép thì nhánh con lớn nhất
// tách ra thành khối riêng, chỗ cũ còn một thẻ "xem khối N". Sau đó các khối được xếp vào ít tờ nhất.
import { bestArrangement, fits, flattenBox, leafBox } from "./foldBoxes.js";
import { CARD, CARD_KIND, mainCard, pointerCard } from "./foldCards.js";
import { ORIENTATION, PT_PER_PX } from "./paper.js";
import { sheetArea, wallGrid } from "./printSheets.js";
import { childNodes, walkPrintTree } from "./printTree.js";
import { packRects } from "./rectPack.js";

export const PANEL = { pad: 12, head: 24, gap: 14, minWidth: 230 };
// Khung khối so với tờ giấy: khối nhỏ dễ lấp kín tờ hơn, khối to ít phải lật qua lại hơn.
const BLOCK_SHARES = [[1, 1], [0.5, 1], [1, 0.5], [0.5, 0.5], [0.34, 1], [0.34, 0.5]];
const BLOCK_COST = 0.05; // mỗi khối thêm coi như tốn thêm 5% tờ giấy
const GROWTH = [3.2, 2.7, 2.3, 2, 1.7, 1.5, 1.35, 1.2, 1.1, 1.05];
const MAX_NAME_PT = { a4: 13, a3: 18, a2: 25 }; // cây ít người không phóng to quá mức này

const isLeaf = (item) => item.ref || !item.groups.length;

// Dựng thẻ một lần cho cả cây; đổi khổ giấy hay cỡ chữ không phải đo lại chữ.
function buildCards(roots, ctx) {
  const cards = new Map();
  const order = new Map();
  walkPrintTree(roots, (item) => {
    order.set(item, order.size);
    cards.set(item, item.ref ? pointerCard(CARD_KIND.REF, item, ctx) : mainCard(item, ctx));
  });
  return { cards, order, natural: new Map() };
}

const groupsOf = (item, ctx, boxOf) => item.groups.map((group) => ({
  title: item.named ? ctx.labels.groupTitle(group) : "", items: group.items, boxes: group.items.map(boxOf),
}));

// Hình của cả nhánh khi không bị khung nào giới hạn; nhớ lại vì mỗi lần thử khổ giấy, cỡ chữ đều hỏi.
function naturalBox(item, source, ctx) {
  const known = source.natural.get(item);
  if (known) return known;
  const card = source.cards.get(item);
  const box = isLeaf(item) ? leafBox(card, item.variant)
    : bestArrangement(card, groupsOf(item, ctx, (child) => naturalBox(child, source, ctx)), undefined, item.variant);
  source.natural.set(item, box);
  return box;
}

// Người chưa nối với ai: gom chung vào khối riêng, xếp thành cột.
function looseBoxes(items, cards, limit) {
  const boxes = [];
  let current = null;
  const start = () => {
    current = { width: 0, height: 0, parts: [], lines: [], labels: [], card: null, x: 0, y: 0 };
    boxes.push(current);
  };
  items.forEach((item) => {
    const box = leafBox(cards.get(item));
    if (!current) start();
    if (current.y && current.y + box.height > Math.min(limit.height, limit.width)) {
      current.x += CARD.width + 14;
      current.y = 0;
      if (current.x + box.width > limit.width) start();
    }
    current.parts.push({ box, x: current.x, y: current.y });
    current.y += box.height + 8;
    current.width = Math.max(current.width, current.x + box.width);
    current.height = Math.max(current.height, current.y - 8);
  });
  return boxes;
}

// Tách cây thành các khối vừa limit. splitGeneration: luôn tách mỗi nhánh kể từ đời này (null = tự chọn).
function splitBlocks(source, ctx, limit, splitGeneration) {
  const { roots, cards, order } = source;
  const blocks = [];
  const detach = (item, box) => {
    blocks.push({ item, box });
    return leafBox(pointerCard(CARD_KIND.STUB, item, ctx), item.variant);
  };
  const boxOf = (item, root = false) => {
    const natural = root || splitGeneration ? null : naturalBox(item, source, ctx);
    if (natural && (isLeaf(item) || fits(natural, limit))) return natural;
    if (isLeaf(item)) return leafBox(cards.get(item), item.variant);
    const groups = groupsOf(item, ctx, (child) => boxOf(child));
    let box = bestArrangement(cards.get(item), groups, limit, item.variant);
    while (!fits(box, limit)) {
      const candidates = groups.flatMap((group) => group.boxes.map((child, index) => ({ group, index, child })))
        .filter(({ child }) => child.parts.length)
        .sort((a, b) => b.child.width * b.child.height - a.child.width * a.child.height);
      if (!candidates.length) break;
      const { group, index, child } = candidates[0];
      group.boxes[index] = detach(group.items[index], child);
      box = bestArrangement(cards.get(item), groups, limit, item.variant);
    }
    return !root && splitGeneration && item.person.generation === splitGeneration ? detach(item, box) : box;
  };
  const loose = roots.filter(isLeaf);
  roots.filter((item) => !isLeaf(item)).forEach((item) => blocks.push({ item, box: boxOf(item, true), root: true }));
  blocks.sort((a, b) => order.get(a.item) - order.get(b.item));
  if (roots.length === 1 && loose.length) return [{ item: loose[0], box: leafBox(cards.get(loose[0])), root: true }];
  return [...blocks, ...looseBoxes(loose, cards, limit).map((box) => ({ item: null, box, loose: true }))];
}

// Với mỗi khối: chỉ số của khối chứa thẻ "xem khối" trỏ tới nó (-1 = khối gốc, không ai trỏ tới).
function sourceIndexes(blocks) {
  const holder = new Map();
  const visit = (box, index) => {
    if (box.card?.kind === CARD_KIND.STUB) holder.set(box.card.person.id, index);
    box.parts.forEach((part) => visit(part.box, index));
  };
  blocks.forEach((block, index) => visit(block.box, index));
  return blocks.map((block) => (block.item ? holder.get(block.item.person.id) ?? -1 : -1));
}

const panelSize = ({ box }) => ({ width: Math.max(PANEL.minWidth, box.width + PANEL.pad * 2), height: box.height + PANEL.pad * 2 + PANEL.head });

function planAt(source, ctx, { area, scale, titleHeight, share, splitGeneration }) {
  const sheet = { width: area.width / scale, height: area.height / scale };
  const firstTop = titleHeight / scale;
  // Khối đầu tiên nằm chung tờ với tiêu đề nên mọi khối đều chừa phần đó: khỏi phải chừa cả tờ đầu trống.
  const limit = { width: sheet.width * share[0] - PANEL.pad * 2, height: (sheet.height - firstTop) * share[1] - PANEL.pad * 2 - PANEL.head };
  const blocks = splitBlocks(source, ctx, limit, splitGeneration);
  const sizes = blocks.map(panelSize);
  // Có mục không thể tách nhỏ hơn tờ giấy (tên quá nhiều vợ con…): thu nhỏ cả bản cho vừa thay vì cắt mất.
  const shrink = Math.max(1, ...sizes.map((size) => Math.max(size.width / sheet.width, size.height / (sheet.height - firstTop))));
  if (shrink > 1.0001) return planAt(source, ctx, { area, scale: scale / (shrink * 1.01), titleHeight, share, splitGeneration });
  // Lấp chỗ trống của tờ liền trước là đủ thì không đưa khối của đời sau lên các tờ đầu.
  // Khối tách ra không lùi về tờ đứng trước khối trỏ tới nó: người đọc chỉ lật tới, không lật ngược.
  const after = sourceIndexes(blocks);
  const [near, anywhere] = [1, Infinity].map((lookBack) => packRects(sizes, { ...sheet, gap: PANEL.gap, firstTop, lookBack, after }));
  const { pages, spots } = near.pages <= anywhere.pages ? near : anywhere;
  return { blocks: blocks.map((block, index) => ({ ...block, ...sizes[index], ...spots[index] })), pages, scale, share, cost: pages + blocks.length * BLOCK_COST };
}

function planOrientation(source, ctx, input, orientation) {
  const { page, area, foot } = sheetArea(input.paper, orientation);
  const base = { area, titleHeight: input.titleHeight, splitGeneration: input.splitGeneration };
  const scale = input.namePt / (CARD.name * PT_PER_PX);
  const plans = BLOCK_SHARES.map((share) => planAt(source, ctx, { ...base, scale, share }));
  const plan = plans.reduce((best, item) => (item.cost < best.cost - 0.001 ? item : best));
  return { ...plan, base, page, area, foot, orientation };
}

// Còn chỗ trống thì phóng chữ to hơn, miễn không tốn thêm tờ và không vụn thêm nhiều khối.
function grow(source, ctx, plan, paper) {
  const cap = MAX_NAME_PT[paper] / (CARD.name * PT_PER_PX);
  for (const factor of GROWTH.filter((value) => plan.scale * value <= cap)) {
    for (const share of [plan.share, [1, 1]]) {
      const bigger = planAt(source, ctx, { ...plan.base, scale: plan.scale * factor, share });
      if (bigger.pages <= plan.pages && bigger.blocks.length <= plan.blocks.length * 1.1 && bigger.scale > plan.scale) return { ...plan, ...bigger };
    }
  }
  return plan;
}

// Đưa hình trên mỗi tờ vào giữa theo chiều ngang.
function centreSheets(plan) {
  const width = plan.area.width / plan.scale;
  const right = new Map();
  plan.blocks.forEach((block) => right.set(block.page, Math.max(right.get(block.page) || 0, block.x + block.width)));
  return plan.blocks.map((block) => ({ ...block, x: block.x + (width - right.get(block.page)) / 2 }));
}

// Đánh số khối theo thứ tự đọc trên từng tờ rồi điền chỗ trỏ tới của các thẻ "xem khối".
function numberBlocks(blocks, measure) {
  const sorted = [...blocks].sort((a, b) => a.page - b.page || a.y - b.y || a.x - b.x).map((block, index) => ({ ...block, number: index + 1 }));
  const homes = new Map();
  const flat = sorted.map((block) => ({ ...block, ...flattenBox(block.box, measure), innerWidth: block.box.width, innerTop: PANEL.pad + PANEL.head }));
  flat.forEach((block) => block.cards.filter((card) => card.kind === CARD_KIND.MAIN)
    .forEach((card) => card.rows.forEach((row) => homes.set(row.person.id, { number: block.number, sheet: block.page + 1 }))));
  const sources = new Map();
  flat.forEach((block) => block.cards.filter((card) => card.kind === CARD_KIND.STUB).forEach((card) => sources.set(card.person.id, { number: block.number, sheet: block.page + 1 })));
  return flat.map(({ box: _box, item, ...block }) => ({
    ...block,
    person: item?.person || null,
    from: item ? sources.get(item.person.id) || null : null,
    cards: block.cards.map((card) => (card.kind === CARD_KIND.MAIN ? card : { ...card, target: homes.get(card.person.id) || null })),
  }));
}

// tree: từ buildPrintTree; labels: các hàm trả chữ (name, years, spouseNote, childNote, groupTitle); measure(text, size, bold) -> px.
// namePt: cỡ tên nhỏ nhất trên giấy; titleHeight: phần đầu tờ thứ nhất dành cho tiêu đề (px trên giấy).
// Trả { page, area, foot, scale, namePt, blocks, sheets, grid }: vị trí khối và thẻ tính theo đơn vị của thẻ, nhân scale ra px trên giấy.
export function planFold({ tree, labels, measure, paper, orientation = ORIENTATION.AUTO, namePt = 6, titleHeight = 0, splitGeneration = null }) {
  const ctx = { labels, measure };
  const source = { roots: tree.roots, ...buildCards(tree.roots, ctx) };
  const input = { paper, namePt, titleHeight, splitGeneration };
  const choices = orientation === ORIENTATION.AUTO ? [ORIENTATION.LANDSCAPE, ORIENTATION.PORTRAIT] : [orientation];
  const best = choices.map((choice) => planOrientation(source, ctx, input, choice)).reduce((a, b) => (b.cost < a.cost - 0.001 ? b : a));
  const { base: _base, ...plan } = grow(source, ctx, best, paper);
  const blocks = numberBlocks(centreSheets(plan), measure);
  return {
    ...plan, blocks, paper,
    namePt: Math.round(CARD.name * plan.scale * PT_PER_PX * 10) / 10,
    sheets: Array.from({ length: plan.pages }, (_, index) => ({ number: index + 1, blocks: blocks.filter((block) => block.page === index) })),
    grid: wallGrid(plan.pages, plan.page),
  };
}

// Các đời có thể chọn làm mốc tách khối: từ đời thứ hai tới đời áp chót có con.
export function splitGenerations(tree) {
  const found = new Set();
  walkPrintTree(tree.roots, (item, depth) => { if (depth && !item.ref && childNodes(item).length) found.add(item.person.generation); });
  return [...found].sort((a, b) => a - b);
}
