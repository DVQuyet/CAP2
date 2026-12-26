// Chọn phần cây để xuất ảnh: đang hiện trên màn hình, cả dòng họ, hoặc nhánh của một người. Hàm thuần.
// Chỉ lấy từ dữ liệu cây đã tải cho người đang đăng nhập, không gọi thêm máy chủ.
import { buildFamilyIndexes, filterTreeData, getAncestorIds, getDescendantIds } from "../../utils/treeFilter.js";
import { layoutTree } from "../layout/autoLayout.js";
import { renderOffsetFor } from "../scene/bounds.js";
import { buildDisplayTree } from "../scene/displayTree.js";
import { buildDisplayTreeLines } from "../scene/lines.js";
import { toInt } from "../geometry.js";

export const EXPORT_SCOPE = {
  VIEW: "view",
  ALL: "all",
  DESCENDANTS: "descendants",
  ANCESTORS: "ancestors",
  BOTH: "both",
};
export const EXPORT_SCOPES = Object.values(EXPORT_SCOPE);
export const scopeNeedsPerson = (scope) => [EXPORT_SCOPE.DESCENDANTS, EXPORT_SCOPE.ANCESTORS, EXPORT_SCOPE.BOTH].includes(scope);

// Id những người thuộc nhánh. Con cháu kèm vợ/chồng của họ (và vợ/chồng của người được chọn);
// tổ tiên chỉ gồm cha mẹ, ông bà… không kèm anh chị em hay vợ/chồng khác.
export function branchPersonIds(scope, personId, { people = [], families = [], childRows = [] }) {
  const indexes = buildFamilyIndexes(people, families, childRows);
  const root = Number(personId);
  if (!indexes.peopleById.has(root)) return new Set();
  const ids = new Set([root]);
  if (scope !== EXPORT_SCOPE.ANCESTORS) {
    getDescendantIds(root, indexes).forEach((id) => ids.add(Number(id)));
    [...ids].forEach((id) => indexes.spousesByPersonId.get(id)?.forEach((spouseId) => ids.add(Number(spouseId))));
  }
  if (scope !== EXPORT_SCOPE.DESCENDANTS) getAncestorIds(root, indexes).forEach((id) => ids.add(Number(id)));
  return ids;
}

function sceneOf({ people, families, childRows }, { cardOrientation, referencePlacements, lineRoutes }) {
  const offset = renderOffsetFor(people);
  const placed = people.map((person) => ({ ...person, tree_x: toInt(person.tree_x, 0) + offset.x, tree_y: toInt(person.tree_y, 0) + offset.y }));
  const tree = buildDisplayTree(placed, families, childRows, { cardOrientation, referencePlacements });
  return { people, nodes: tree.nodes, lines: buildDisplayTreeLines(tree, families, childRows, lineRoutes, { controls: false }) };
}

// source: { people (đã có vị trí), families, childRows, references, lineRoutes, cardOrientation }.
// Cả dòng họ và nhánh con cháu giữ cách xếp đang có trên cây; có tổ tiên thì xếp lại cho gọn,
// vì các đời trên thường nằm rất xa nhau khi bỏ anh chị em ở giữa.
export function buildExportScene({ scope, personId, people = [], families = [], childRows = [], references = [], lineRoutes = {}, cardOrientation }) {
  const all = { people, families, childRows };
  if (scope === EXPORT_SCOPE.ALL) return sceneOf(all, { cardOrientation, referencePlacements: references, lineRoutes });
  const branch = filterTreeData(people, families, childRows, branchPersonIds(scope, personId, all));
  if (scope === EXPORT_SCOPE.DESCENDANTS) return sceneOf(branch, { cardOrientation, referencePlacements: references, lineRoutes });
  const auto = layoutTree(branch.people, branch.families, branch.childRows);
  return sceneOf({ ...branch, people: auto.people }, { cardOrientation, referencePlacements: auto.references, lineRoutes: {} });
}

// Số người và số đời có trong ảnh (thẻ nhắc lại không tính thêm).
export function exportStats(people = []) {
  const generations = new Set(people.map((person) => toInt(person.generation, 1) || 1));
  return { people: people.length, generations: generations.size };
}
