import { buildFamilyIndexes, getAncestorIds, getDescendantIds } from "../treeFilter.js";

// Logic thuần cho thu gọn/mở rộng nhánh cây: không đụng dữ liệu hay bố cục thủ công đã lưu.
// "collapsed" = người có nhánh con cháu bị ẩn; "hiddenAncestors" = người bị ẩn vì ở đời trên cửa sổ hiển thị.

const asArray = (value) => (Array.isArray(value) ? value : []);
const toId = (value) => {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : null;
};

export const DEFAULT_ANCESTOR_GENERATIONS = 1;
export const DEFAULT_DESCENDANT_GENERATIONS = 2;
export const DEFAULT_FOUNDER_GENERATIONS = 3;
// Các đời quanh mình của MỌI nhánh vượt số này thì chỉ mở đường từ thủy tổ tới mình.
export const DEFAULT_VISIBLE_LIMIT = 80;

const BIG_BRANCH = 40;

export function buildCollapseStorageKey(accountId, clanId) {
  return `cap2.tree.collapsed.${accountId || "anon"}.${clanId || "default"}`;
}

export function resolveSelfPersonId(account, people = []) {
  const list = asArray(people);
  const personId = toId(account?.person_id ?? account?.personId);
  if (personId && list.some((person) => Number(person.id) === personId)) return personId;
  const accountId = toId(account?.account_id ?? account?.accountId ?? account?.id);
  if (!accountId) return null;
  const matched = list.find((person) => Number(person.account_id) === accountId);
  return matched ? Number(matched.id) : null;
}

// Đời của từng người: người có cha mẹ = 1 + đời lớn nhất của cha mẹ; người không có cha mẹ lấy đời của vợ/chồng (nếu có), không thì 0.
export function computeGenerations(indexes) {
  const memo = new Map();
  const visiting = new Set();
  const gen = (id) => {
    if (memo.has(id)) return memo.get(id);
    if (visiting.has(id)) return 0;
    visiting.add(id);
    const parents = asArray(indexes.parentsByChildId.get(id)).filter((parentId) => indexes.peopleById.has(parentId));
    let value = 0;
    if (parents.length) {
      value = 1 + Math.max(...parents.map(gen));
    } else {
      const spouseGens = [...(indexes.spousesByPersonId.get(id) || [])]
        .filter((spouseId) => asArray(indexes.parentsByChildId.get(spouseId)).length > 0)
        .map(gen);
      if (spouseGens.length) value = Math.max(...spouseGens);
    }
    visiting.delete(id);
    memo.set(id, value);
    return value;
  };
  indexes.peopleById.forEach((_person, id) => gen(id));
  return memo;
}

// Tổ tiên của một người và của vợ/chồng người đó: thu gọn bất kỳ ai trong số này đều làm người đó bị ẩn.
function computeOpenPath(personId, indexes) {
  const open = new Set();
  [personId, ...(indexes.spousesByPersonId.get(personId) || [])]
    .forEach((root) => getAncestorIds(root, indexes).forEach((id) => open.add(id)));
  return open;
}

// Dòng họ đông: mở đường từ thủy tổ tới mình và con cháu mình; các nhánh bên thu gọn thành số "+N" bấm để mở.
function collapseAroundSelf(self, indexes, generations, lastGeneration) {
  const open = computeOpenPath(self, indexes);
  getDescendantIds(self, indexes).forEach((id) => open.add(id));
  [self, ...getDescendantIds(self, indexes)].forEach((id) => indexes.spousesByPersonId.get(id)?.forEach((spouseId) => open.add(spouseId)));
  const collapsed = new Set();
  indexes.childrenByParentId.forEach((children, id) => {
    if (children.size && indexes.peopleById.has(id) && (!open.has(id) || generations.get(id) >= lastGeneration)) collapsed.add(id);
  });
  return { collapsed, hiddenAncestors: new Set() };
}

export function computeDefaultCollapseState({
  people = [],
  families = [],
  childRows = [],
  selfId = null,
  ancestors = DEFAULT_ANCESTOR_GENERATIONS,
  descendants = DEFAULT_DESCENDANT_GENERATIONS,
  founderGenerations = DEFAULT_FOUNDER_GENERATIONS,
} = {}) {
  const indexes = buildFamilyIndexes(people, families, childRows);
  const generations = computeGenerations(indexes);
  const self = toId(selfId);
  const hasSelf = self && generations.has(self);
  const lo = hasSelf ? Math.max(0, generations.get(self) - ancestors) : 0;
  const hi = hasSelf ? generations.get(self) + descendants : founderGenerations - 1;
  const shown = [...generations.values()].filter((value) => value >= lo && value <= hi).length;
  if (hasSelf && shown > DEFAULT_VISIBLE_LIMIT) return collapseAroundSelf(self, indexes, generations, hi);
  const collapsed = new Set();
  const hiddenAncestors = new Set();
  generations.forEach((value, id) => {
    if (value < lo) hiddenAncestors.add(id);
    else if (value === hi && (indexes.childrenByParentId.get(id)?.size || 0) > 0) collapsed.add(id);
  });
  return { collapsed, hiddenAncestors };
}

// Những gì cần mở ra để `targetId` hiện lên: nhánh của tổ tiên (và của vợ/chồng nó) + chính nó nếu bị ẩn làm "đời trên".
export function computeExpandForTarget(targetId, people = [], families = [], childRows = []) {
  return expandTargetFromIndexes(targetId, buildFamilyIndexes(people, families, childRows));
}

export function expandTargetFromIndexes(targetId, indexes) {
  const target = toId(targetId);
  if (!target || !indexes.peopleById.has(target)) return { collapse: new Set(), hiddenAncestors: new Set() };
  const collapse = computeOpenPath(target, indexes);
  return { collapse, hiddenAncestors: new Set([target, ...(indexes.spousesByPersonId.get(target) || []), ...collapse]) };
}

// Bấm thu/mở nhánh của một người, trả tập thu gọn mới. Con cái bị ẩn khi cha HOẶC mẹ đang thu gọn, nên mở nhánh phải mở cả
// vợ/chồng; mặc định 3 đời thu gọn cả hai người, trước đây phải bấm mở ở từng nửa thẻ mới thấy con. deep: mở hết các đời dưới;
// không thì nhánh đông chỉ mở thêm một đời, các con có con cháu vẫn mang số "+N".
export function toggleBranch(collapsed, personId, indexes, { deep = false } = {}) {
  const next = new Set(collapsed);
  if (!next.has(personId)) return next.add(personId);
  const descendants = getDescendantIds(personId, indexes);
  const open = (id) => {
    next.delete(id);
    indexes.spousesByPersonId.get(id)?.forEach((spouseId) => next.delete(spouseId));
  };
  open(personId);
  if (deep) descendants.forEach(open);
  else if (descendants.size > BIG_BRANCH) {
    indexes.childrenByParentId.get(personId)?.forEach((id) => { if (indexes.childrenByParentId.get(id)?.size) next.add(id); });
  }
  return next;
}

export function serializeCollapseState({ collapsed, hiddenAncestors } = {}) {
  return JSON.stringify({ collapsed: [...(collapsed || [])], hiddenAncestors: [...(hiddenAncestors || [])] });
}

// Trả null nếu không có/hỏng; id không còn trong cây bị bỏ.
export function parseCollapseState(raw, people = []) {
  if (!raw) return null;
  try {
    const data = JSON.parse(raw);
    if (!data || !Array.isArray(data.collapsed) || !Array.isArray(data.hiddenAncestors)) return null;
    const known = new Set(asArray(people).map((person) => Number(person.id)));
    const keep = (list) => new Set(list.map(Number).filter((id) => known.has(id)));
    return { collapsed: keep(data.collapsed), hiddenAncestors: keep(data.hiddenAncestors) };
  } catch {
    return null;
  }
}

export function loadCollapseState(key, people) {
  try {
    return parseCollapseState(window.localStorage.getItem(key), people);
  } catch {
    return null;
  }
}

export function saveCollapseState(key, state) {
  try {
    window.localStorage.setItem(key, serializeCollapseState(state));
  } catch {
    // localStorage bị chặn: bỏ qua, trạng thái chỉ sống trong phiên.
  }
}
