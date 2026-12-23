// Một người có nhiều vợ/chồng: thanh ngang xuống con của các cuộc hôn nhân nằm chung khe giữa hai đời.
// Hai thanh cùng độ cao mà chung một đoạn thì dính thành một, không biết con của ai. Chia mỗi cuộc hôn nhân một độ cao
// riêng (ctx.railY) khi cần; cây không có chồng lấn thì giữ nguyên cách vẽ mặc định.
import { UNION_RAIL_GAP } from "../config.js";
import { asArray, bottomY, centerX, topY } from "../geometry.js";

const MIN_CHILD_CLEARANCE = 28;

const spanOf = (ctx) => {
  const xs = ctx.childNodes.map(centerX);
  const trunkX = centerX(ctx.parentNode);
  return { ctx, trunkX, xs, left: Math.min(trunkX, ...xs), right: Math.max(trunkX, ...xs) };
};
const inside = (x, span) => x > span.left && x < span.right;
const overlaps = (a, b) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1;

// Số chỗ cắt nhau nếu thanh của `upper` nằm trên thanh của `lower`:
// thân của `lower` xuyên qua thanh trên, nhánh con của `upper` xuyên qua thanh dưới.
const crossings = (upper, lower) => Number(inside(lower.trunkX, upper)) + upper.xs.filter((x) => inside(x, lower)).length;

// Gom các cuộc hôn nhân có chung người (trực tiếp hoặc qua người ở giữa).
function groupByHub(unionAnchors) {
  const groupOf = new Map();
  unionAnchors.forEach((anchor, familyId) => {
    const hubIds = asArray(anchor.hubIds);
    if (!hubIds.length) return;
    const joined = new Set(hubIds.map((id) => groupOf.get(id)).filter(Boolean));
    const group = { hubIds: new Set(hubIds), familyIds: new Set([familyId]), unionY: anchor.belowUnionY ?? -Infinity };
    joined.forEach((other) => {
      other.hubIds.forEach((id) => group.hubIds.add(id));
      other.familyIds.forEach((id) => group.familyIds.add(id));
      group.unionY = Math.max(group.unionY, other.unionY);
    });
    group.hubIds.forEach((id) => groupOf.set(id, group));
  });
  return new Set(groupOf.values());
}

// Tầng của từng thanh (0 là trên cùng): thanh chồng lấn nhau thì khác tầng, thanh rời nhau được dùng chung tầng.
function levelsOf(spans) {
  const above = (a, b) => overlaps(a, b) && crossings(a, b) < crossings(b, a);
  const levels = new Map();
  const visiting = new Set();
  const visit = (span) => {
    if (levels.has(span) || visiting.has(span)) return;
    visiting.add(span);
    spans.filter((other) => other !== span && above(other, span)).forEach(visit);
    const taken = spans.filter((other) => levels.has(other) && overlaps(other, span)).map((other) => levels.get(other));
    levels.set(span, taken.length ? Math.max(...taken) + 1 : 0);
  };
  spans.forEach(visit);
  return levels;
}

export function assignRails(contexts, unionAnchors) {
  const contextById = new Map(contexts.map((ctx) => [ctx.familyId, ctx]));
  groupByHub(unionAnchors).forEach((group) => {
    const spans = [...group.familyIds].map((id) => contextById.get(id)).filter(Boolean).map(spanOf);
    if (!spans.length || (spans.length < 2 && group.unionY === -Infinity)) return;
    const levels = levelsOf(spans);
    const count = Math.max(...levels.values()) + 1;
    if (count === 1 && group.unionY === -Infinity) return;
    const cardBottom = Math.max(...spans.filter(({ ctx }) => ctx.parentNode.belowUnionY == null).map(({ ctx }) => bottomY(ctx.parentNode)));
    const start = Math.max(cardBottom, group.unionY);
    const childTop = Math.min(...spans.flatMap(({ ctx }) => ctx.childNodes.map(topY)));
    const step = Math.min(UNION_RAIL_GAP, (childTop - MIN_CHILD_CLEARANCE - start) / count);
    if (step <= 0) return;
    // Tầng dưới cùng giữ độ cao mặc định nếu khe còn đủ chỗ cho các tầng phía trên.
    const lowest = Math.max(start + step * count, group.unionY === -Infinity ? start + (childTop - start) * 0.46 : -Infinity);
    spans.forEach((span) => { span.ctx.railY = Math.round(lowest - step * (count - 1 - levels.get(span))); });
  });
}
