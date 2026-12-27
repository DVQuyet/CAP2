import { useCallback, useEffect, useMemo, useState } from "react";
import { computeDefaultCollapseState, expandTargetFromIndexes, loadCollapseState, saveCollapseState, toggleBranch } from "../utils/tree-editor/treeCollapse";
import { revealHiddenIds } from "../utils/treePathHighlight";
import { buildFamilyIndexes, filterTreeData, getAncestorIds, getHiddenDescendantIds, getRelatedRootViewIds } from "../utils/treeFilter";

const asArray = (value) => (Array.isArray(value) ? value : []);

export function useTreeViewMode({ people = [], families = [], childRows = [], storageKey = null, selfPersonId = null }) {
  const [mode, setMode] = useState("full");
  const [rootPersonId, setRootPersonId] = useState(null);
  const [collapsedIds, setCollapsedIds] = useState(() => new Set());
  const [hiddenAncestorIds, setHiddenAncestorIds] = useState(() => new Set());
  // Người cần hiện tạm thời (đường quan hệ được tô sáng): không đổi và không lưu trạng thái thu gọn của người dùng.
  const [revealIds, setRevealIds] = useState(null);
  // Người vừa thu/mở nhánh: cây còn rộng hơn khung thì canh vào người này thay vì nhảy về chỗ khác.
  const [toggledId, setToggledId] = useState(null);

  // Khởi tạo một lần cho mỗi khóa (người dùng + dòng họ): đọc trạng thái đã nhớ, không có thì mặc định 3 đời quanh "tôi".
  const [initKey, setInitKey] = useState(null);
  if (storageKey && initKey !== storageKey && asArray(people).length) {
    const state = loadCollapseState(storageKey, people) || computeDefaultCollapseState({ people, families, childRows, selfId: selfPersonId });
    setCollapsedIds(state.collapsed);
    setHiddenAncestorIds(state.hiddenAncestors);
    setInitKey(storageKey);
  }
  useEffect(() => {
    if (storageKey && initKey === storageKey) saveCollapseState(storageKey, { collapsed: collapsedIds, hiddenAncestors: hiddenAncestorIds });
  }, [collapsedIds, hiddenAncestorIds, initKey, storageKey]);

  const expandAll = useCallback(() => {
    setToggledId(null);
    setCollapsedIds(new Set());
    setHiddenAncestorIds(new Set());
  }, []);
  const resetCollapse = useCallback(() => {
    setToggledId(null);
    const state = computeDefaultCollapseState({ people, families, childRows, selfId: selfPersonId });
    setCollapsedIds(state.collapsed);
    setHiddenAncestorIds(state.hiddenAncestors);
  }, [childRows, families, people, selfPersonId]);

  const baseVisibleIds = useMemo(() => {
    if (mode === "root" && rootPersonId) {
      return getRelatedRootViewIds(rootPersonId, people, families, childRows);
    }
    return new Set(asArray(people).map((person) => Number(person.id)));
  }, [childRows, families, mode, people, rootPersonId]);

  const visibleData = useMemo(() => {
    let hidden = getHiddenDescendantIds([...collapsedIds], people, families, childRows);
    hiddenAncestorIds.forEach((id) => hidden.add(Number(id)));
    if (revealIds?.size) hidden = revealHiddenIds(hidden, revealIds);
    const ids = new Set([...baseVisibleIds].filter((id) => !hidden.has(Number(id))));
    if (revealIds?.size) {
      const known = new Set(asArray(people).map((person) => Number(person.id)));
      revealIds.forEach((id) => { if (known.has(Number(id))) ids.add(Number(id)); });
    }
    return filterTreeData(people, families, childRows, ids);
  }, [baseVisibleIds, childRows, collapsedIds, families, hiddenAncestorIds, people, revealIds]);

  const setFullMode = useCallback(() => {
    setMode("full");
    setRootPersonId(null);
    setToggledId(null);
  }, []);

  const setRootMode = useCallback((personId) => {
    const id = Number(personId);
    if (!Number.isFinite(id) || id <= 0) return;
    setMode("root");
    setRootPersonId(id);
    setToggledId(null);
  }, []);

  // Chỉ lập chỉ mục khi thao tác nhánh lần đầu. Đổi dữ liệu thì bỏ chỉ mục cũ.
  const branchIndexes = useMemo(() => {
    let indexes;
    return () => (indexes ??= buildFamilyIndexes(people, families, childRows));
  }, [people, families, childRows]);

  const toggleCollapse = useCallback((personId) => {
    const id = Number(personId);
    if (!Number.isFinite(id) || id <= 0) return;
    setToggledId(id);
    const indexes = branchIndexes();
    setCollapsedIds((current) => toggleBranch(current, id, indexes));
  }, [branchIndexes]);

  const toggleDescendantBranch = useCallback((personId) => {
    const id = Number(personId);
    if (!Number.isFinite(id) || id <= 0) return;
    setToggledId(id);
    const indexes = branchIndexes();
    setCollapsedIds((current) => toggleBranch(current, id, indexes, { deep: true }));
  }, [branchIndexes]);

  const toggleAncestorBranch = useCallback((personId) => {
    const id = Number(personId);
    if (!Number.isFinite(id) || id <= 0) return;
    const ancestors = getAncestorIds(id, branchIndexes());
    if (!ancestors.size) return;
    setToggledId(id);
    setHiddenAncestorIds((current) => {
      const next = new Set(current);
      const hasHiddenAncestor = Array.from(ancestors).some((ancestorId) => next.has(Number(ancestorId)));
      if (hasHiddenAncestor) {
        ancestors.forEach((ancestorId) => next.delete(Number(ancestorId)));
      } else {
        ancestors.forEach((ancestorId) => next.add(Number(ancestorId)));
      }
      return next;
    });
  }, [branchIndexes]);

  const expandPathToPerson = useCallback((personId) => {
    const target = expandTargetFromIndexes(personId, branchIndexes());
    if (!target.hiddenAncestors.size) return;
    setCollapsedIds((current) => {
      const next = new Set(current);
      target.collapse.forEach((id) => next.delete(id));
      return next;
    });
    setHiddenAncestorIds((current) => {
      const next = new Set(current);
      target.hiddenAncestors.forEach((id) => next.delete(id));
      return next;
    });
  }, [branchIndexes]);

  return {
    mode,
    rootPersonId,
    collapsedIds,
    hiddenAncestorIds,
    visibleData,
    setFullMode,
    setRootMode,
    toggleCollapse,
    toggleDescendantBranch,
    toggleAncestorBranch,
    expandPathToPerson,
    expandAll,
    resetCollapse,
    revealIds,
    setRevealIds,
    toggledId,
  };
}
