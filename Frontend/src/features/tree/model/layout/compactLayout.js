// Xếp gọn phần cây ĐANG HIỆN khi có nhánh thu gọn hoặc đời bị ẩn. Vị trí của cả cây chừa chỗ cho mọi người, nên cây vài nghìn
// người mở ba đời đầu sẽ có các thẻ cách nhau hàng chục nghìn px. Kết quả là độ dời của từng người so với vị trí cả cây:
//   vị trí vẽ = vị trí cả cây (kể cả đoạn đã kéo tay) + độ dời.
// Nhờ vậy vị trí lưu ở máy chủ không đổi hệ tọa độ, và thẻ đã kéo tay vẫn lệch khỏi chỗ tự xếp đúng đoạn người dùng đã kéo.
import { asArray, toInt } from "../geometry.js";
import { filterTreeData } from "../../utils/treeFilter.js";
import { layoutTree } from "./autoLayout.js";

// Cây được sắp bằng tay nhiều hơn mức này, hoặc có thẻ kéo đi quá xa, thì giữ nguyên bố cục của người dùng.
export const MAX_MOVED_SHARE = 0.1;
export const MAX_MOVED_DISTANCE = 6000;
// Chỉ xếp lại khi bề ngang hẹp đi rõ rệt: cây nhỏ xếp lại không lợi gì (có khi còn rộng hơn) mà thẻ thì đổi chỗ.
export const MAX_COMPACT_RATIO = 0.8;

// people: vị trí đang dùng (đã trộn vị trí kéo tay); autoPeople: kết quả tự sắp xếp của cùng bản dữ liệu.
export function canCompact(people, autoPeople) {
  const autoById = new Map(asArray(autoPeople).map((person) => [Number(person.id), person]));
  let moved = 0;
  for (const person of asArray(people)) {
    const auto = autoById.get(Number(person.id));
    const distance = auto
      ? Math.max(Math.abs(toInt(person.tree_x) - toInt(auto.tree_x)), Math.abs(toInt(person.tree_y) - toInt(auto.tree_y)))
      : 0;
    if (distance > MAX_MOVED_DISTANCE) return false;
    if (distance > 0) moved += 1;
  }
  return moved <= asArray(people).length * MAX_MOVED_SHARE;
}

function spanX(people) {
  const xs = people.map((person) => toInt(person.tree_x));
  return xs.reduce((max, x) => Math.max(max, x), -Infinity) - xs.reduce((min, x) => Math.min(min, x), Infinity);
}

// Trả { shifts: Map<id, { x, y }>, references } cho những người đang hiện; null khi dùng thẳng vị trí cả cây (cả cây đang hiện,
// hoặc xếp lại không hẹp đi đáng kể).
export function compactVisible(visibleIds, autoPeople, families, childRows) {
  const all = asArray(autoPeople);
  if (!visibleIds.length || visibleIds.length >= all.length) return null;
  const visible = filterTreeData(all, families, childRows, new Set(visibleIds));
  const { people, references } = layoutTree(visible.people, visible.families, visible.childRows);
  if (spanX(people) > spanX(visible.people) * MAX_COMPACT_RATIO) return null;
  const autoById = new Map(visible.people.map((person) => [Number(person.id), person]));
  const shifts = new Map(people.map((person) => {
    const auto = autoById.get(Number(person.id));
    return [Number(person.id), { x: toInt(person.tree_x) - toInt(auto.tree_x), y: toInt(person.tree_y) - toInt(auto.tree_y) }];
  }));
  return { shifts, references };
}

export const shiftPeople = (people, shifts) => people.map((person) => {
  const shift = shifts.get(Number(person.id));
  return shift && (shift.x || shift.y) ? { ...person, tree_x: toInt(person.tree_x) + shift.x, tree_y: toInt(person.tree_y) + shift.y } : person;
});

const X_ROUTES = new Set(["trunkX", "parentBranchX", "baseX", "directX", "parentAnchorX"]);
const CHILD_X = /^childX:(?:single|couple)_(\d+)/;

// Đường nối kéo tay lưu hoành độ theo vị trí cả cây: khi vẽ gọn phải dời theo cha mẹ, hoặc theo người con với khóa childX.
export function routeShiftX(routeKey, family, shifts) {
  const shiftOf = (id) => shifts.get(Number(id))?.x;
  const child = CHILD_X.exec(routeKey);
  if (child) return shiftOf(child[1]) ?? 0;
  // Thẻ tham chiếu (childX:ref_...) đặt theo cha mẹ ở nhà đó nên cũng dời theo cha mẹ.
  return X_ROUTES.has(routeKey) || routeKey.startsWith("childX:ref_") ? shiftOf(family?.father_id) ?? shiftOf(family?.mother_id) ?? 0 : 0;
}

export function shiftLineRoutes(lineRoutes, families, shifts) {
  const familyById = new Map(asArray(families).map((family) => [String(Number(family.id)), family]));
  return Object.fromEntries(Object.entries(lineRoutes || {}).map(([familyId, routes]) => {
    const family = familyById.get(familyId);
    if (!family || !routes || typeof routes !== "object") return [familyId, routes];
    return [familyId, Object.fromEntries(Object.entries(routes).map(([key, value]) => {
      const shift = Number.isFinite(Number(value)) ? routeShiftX(key, family, shifts) : 0;
      return [key, shift ? Number(value) + shift : value];
    }))];
  }));
}
