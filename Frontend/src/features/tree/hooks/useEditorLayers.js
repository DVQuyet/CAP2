import { useMemo } from "react";
import { guardTapClick } from "../model/tapClickGuard.js";
import { useStableCallback } from "./useStableCallback";
import { filterLinesInWindow, filterNodesInWindow, lineBounds } from "../utils/tree-editor/treeViewport";

export function useEditorLayers({ editor, view, layout, scene, drag, navigation, person, creation, audit }) {
  const {
    canEditAll, canEditPerson, selectedId, selectedType, selectedCoupleId, focusedPersonId,
    chatHighlightIds, selfPersonId,
  } = editor;
  const { renderWindow, treeDisplayMode } = view;
  const { treeStyle } = layout;
  const {
    treeSearch, treeViewMode, treeRealtime, displayNodes, displayNodeByPersonId, lines, pathHighlight,
    selectedRelatedIds, childCountByParentId, lineageControlsByPersonId, founderIds, bloodLinePersonIds,
  } = scene;
  const {
    selectedDisplayNodeIds, beginLineDrag, beginCardResize, draggingId, handleCardPointerDown,
    handleCouplePointerDown,
  } = drag;
  const { focusPerson } = navigation;
  const { openPersonEditor, handleDeletePersonByCard } = person;
  const { openQuickCreateDialog } = creation;
  const { validationErrors } = audit;
  // A2.4: hàm ổn định cho thẻ React.memo. A2.5: chỉ vẽ thẻ/đường nối giao với cửa sổ vẽ (vùng nhìn + 1 màn hình).
  const stableBeginLineDrag = useStableCallback(beginLineDrag);
  const stableCardHandlers = {
    onCardPointerDown: useStableCallback((event, node) => { guardTapClick(window, event); handleCardPointerDown(event, node); }),
    onCardResizePointerDown: useStableCallback(beginCardResize),
    onEditPerson: useStableCallback(openPersonEditor),
    onDeletePerson: useStableCallback(handleDeletePersonByCard),
    onQuickCreate: useStableCallback(openQuickCreateDialog),
    onCouplePointerDown: useStableCallback((event, node) => { guardTapClick(window, event); handleCouplePointerDown(event, node); }),
    onOpenReference: useStableCallback((personId) => focusPerson(personId, { scale: 1.1 })),
    onToggleCollapse: useStableCallback(treeViewMode.toggleCollapse),
    onToggleDescendants: useStableCallback(treeViewMode.toggleDescendantBranch),
    onToggleAncestors: useStableCallback(treeViewMode.toggleAncestorBranch),
  };
  const cardHighlightOptions = useMemo(() => ({
    onlinePersonIds: treeRealtime.onlinePersonIds,
    editingPersonIds: treeRealtime.editingPersonIds,
    searchPersonId: treeSearch.highlightedPersonId,
    searchPersonIds: pathHighlight ? null : chatHighlightIds,
    pathPersonIds: pathHighlight?.nodeIds,
    selfPersonId,
    validationErrors,
  }), [chatHighlightIds, pathHighlight, selfPersonId, treeRealtime.editingPersonIds, treeRealtime.onlinePersonIds, treeSearch.highlightedPersonId, validationErrors]);
  const lineBoundsByLine = useMemo(() => new Map(lines.map((line) => [line, lineBounds(line)])), [lines]);
  const visibleLines = useMemo(
    () => filterLinesInWindow(lines, lineBoundsByLine, renderWindow),
    [lineBoundsByLine, lines, renderWindow],
  );
  const visibleNodes = useMemo(() => {
    // Thẻ đang kéo hoặc đang chọn luôn được giữ để không mất focus bàn phím/thao tác khi ra khỏi cửa sổ.
    const keepIds = new Set(selectedDisplayNodeIds);
    const keepPersonIds = [draggingId, selectedId, focusedPersonId].filter((id) => id != null).map(Number);
    keepPersonIds.forEach((personId) => {
      const node = displayNodeByPersonId.get(personId);
      if (node) keepIds.add(node.id);
    });
    if (draggingId != null) keepIds.add(draggingId);
    return filterNodesInWindow(displayNodes, renderWindow, keepIds);
  }, [displayNodeByPersonId, displayNodes, draggingId, focusedPersonId, renderWindow, selectedDisplayNodeIds, selectedId]);

  const cardLayerContext = {
    selectedRelatedIds, selectedType, selectedId, focusedPersonId, selectedCoupleId, selectedDisplayNodeIds,
    pathPersonIds: pathHighlight?.nodeIds, draggingId, canEditPerson, canEditAll, bloodLinePersonIds, founderIds,
    childCountByParentId, lineageControlsByPersonId, collapsedIds: treeViewMode.collapsedIds,
    hiddenAncestorIds: treeViewMode.hiddenAncestorIds, cardOrientation: treeStyle.cardOrientation,
    displayMode: treeDisplayMode, fontSize: treeStyle.fontSize, highlightOptions: cardHighlightOptions, ...stableCardHandlers,
  };

  return { stableBeginLineDrag, visibleLines, visibleNodes, cardLayerContext };
}
