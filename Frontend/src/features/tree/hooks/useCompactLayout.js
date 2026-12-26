import { useCallback, useMemo, useState } from "react";
import { canCompact, compactVisible, routeShiftX, shiftLineRoutes, shiftPeople } from "../model/layout/compactLayout.js";

const sameIds = (a, b) => a.length === b.length && a.every((id, index) => id === b[index]);

// Vị trí để VẼ của phần cây đang hiện: xếp gọn khi có nhánh thu gọn, ngược lại đúng vị trí cả cây. Kéo thẻ không xếp lại,
// chỉ cộng độ dời đã có. Có xếp gọn hay không chốt theo từng bản dữ liệu: đang kéo dở thì cây không nhảy sang kiểu khác.
export function useCompactLayout(editor, visible, lineRoutes) {
  const { canonicalTree, autoLayout, loadedPeople } = editor;
  const { families, childRows } = canonicalTree;
  const allowed = useMemo(() => canCompact(loadedPeople, autoLayout.people), [autoLayout.people, loadedPeople]);
  const nextIds = useMemo(() => visible.people.map((person) => Number(person.id)), [visible.people]);
  const [knownIds, setKnownIds] = useState(nextIds);
  const ids = sameIds(knownIds, nextIds) ? knownIds : nextIds;
  if (ids !== knownIds) setKnownIds(ids);

  const compact = useMemo(
    () => (allowed ? compactVisible(ids, autoLayout.people, families, childRows) : null),
    [allowed, autoLayout.people, childRows, families, ids],
  );
  const people = useMemo(() => (compact ? shiftPeople(visible.people, compact.shifts) : visible.people), [compact, visible.people]);
  const routes = useMemo(() => (compact ? shiftLineRoutes(lineRoutes, families, compact.shifts) : lineRoutes), [compact, families, lineRoutes]);
  // Đường nối kéo tay: tọa độ trên màn hình trừ độ dời này ra tọa độ cần lưu.
  const routeShift = useCallback((familyId, routeKey) => (
    compact ? routeShiftX(routeKey, families.find((family) => Number(family.id) === familyId), compact.shifts) : 0
  ), [compact, families]);
  return { people, routes, references: compact ? compact.references : autoLayout.references, routeShift };
}
