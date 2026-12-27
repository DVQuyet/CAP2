import { useCallback, useMemo } from "react";
import { canCompact, compactVisible, routeShiftX, shiftLineRoutes, shiftPeople } from "../model/layout/compactLayout.js";

// Giữ đúng một bố cục gọn cho mỗi bản cây. Mở toàn cây không xóa kết quả
// vừa gập. Chỉ nhớ độ dời theo id để vẫn áp dụng được vị trí kéo tay mới.
function createCompactLookup(autoPeople, families, childRows) {
  let ids = [];
  let result = null;
  return (people) => {
    if (!people.length || people.length >= autoPeople.length) return null;
    if (ids.length === people.length && people.every((person, i) => Number(person.id) === ids[i])) return result;
    const next = people.map((person) => Number(person.id));
    result = compactVisible(next, autoPeople, families, childRows);
    ids = next;
    return result;
  };
}

// Vị trí để VẼ của phần cây đang hiện: xếp gọn khi có nhánh thu gọn, ngược lại đúng vị trí cả cây. Kéo thẻ không xếp lại,
// chỉ cộng độ dời đã có. Có xếp gọn hay không chốt theo từng bản dữ liệu: đang kéo dở thì cây không nhảy sang kiểu khác.
export function useCompactLayout(editor, visible, lineRoutes) {
  const { canonicalTree, autoLayout, loadedPeople } = editor;
  const { families, childRows } = canonicalTree;
  const allowed = useMemo(() => canCompact(loadedPeople, autoLayout.people), [autoLayout.people, loadedPeople]);
  const lookup = useMemo(
    () => createCompactLookup(autoLayout.people, families, childRows),
    [autoLayout.people, families, childRows],
  );
  const compact = useMemo(() => (allowed ? lookup(visible.people) : null), [allowed, lookup, visible.people]);
  const people = useMemo(() => (compact ? shiftPeople(visible.people, compact.shifts) : visible.people), [compact, visible.people]);
  const routes = useMemo(() => (compact ? shiftLineRoutes(lineRoutes, families, compact.shifts) : lineRoutes), [compact, families, lineRoutes]);
  // Đường nối kéo tay: tọa độ trên màn hình trừ độ dời này ra tọa độ cần lưu.
  const routeShift = useCallback((familyId, routeKey) => (
    compact ? routeShiftX(routeKey, families.find((family) => Number(family.id) === familyId), compact.shifts) : 0
  ), [compact, families]);
  return { people, routes, references: compact ? compact.references : autoLayout.references, routeShift };
}
