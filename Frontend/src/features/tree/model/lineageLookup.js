import { getAncestorIds, getDescendantIds } from "../utils/treeFilter.js";

// Một thẻ đơn không cần đếm con cháu. Thẻ đôi chỉ cần số đếm khi đang gập.
function cardLineage(id, indexes) {
  let ancestors;
  let descendants;
  return {
    get ancestorIds() {
      return ancestors ??= [...getAncestorIds(id, indexes)];
    },
    get descendantIds() {
      return descendants ??= [...getDescendantIds(id, indexes)];
    },
    get hasAncestors() {
      return this.ancestorIds.length > 0;
    },
    get hasDescendants() {
      const children = indexes.childrenByParentId.get(id);
      return !!children && children.size > (children.has(id) ? 1 : 0);
    },
  };
}

// Giới hạn bộ nhớ đệm trong một phiên bản quan hệ, chỉ tạo khi thẻ vào vùng vẽ.
export function createLineageLookup(indexes) {
  const cards = new Map();
  return {
    get(id) {
      if (!Number.isFinite(id) || !indexes.peopleById.has(id)) return undefined;
      if (!cards.has(id)) cards.set(id, cardLineage(id, indexes));
      return cards.get(id);
    },
  };
}
