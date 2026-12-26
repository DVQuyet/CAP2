import { useCallback, useState } from "react";
import { asArray } from "../utils/tree-editor/treePersonUtils.js";
import { normalizeSelectionRect, nodeIntersectsRect } from "../model/editorGeometry.js";
import { dragPreview } from "../utils/tree-editor/dragPreview.js";

export function useBulkSelection(editor, view, scene) {
  const { t, canEditAll, canEditPerson, setStatus } = editor;
  const { treeRef, scaleRef } = view;
  const { displayNodes } = scene;
  const [bulkMoveMode, setBulkMoveMode] = useState(false);
  const [bulkSelectionRect, setBulkSelectionRect] = useState(null);
  const [selectedDisplayNodeIds, setSelectedDisplayNodeIds] = useState(() => new Set());

  const canvasPointFromEvent = useCallback((event) => {
    const rect = treeRef.current?.getBoundingClientRect();
    const scale = scaleRef.current || 1;
    if (!rect) return { x: 0, y: 0 };
    return {
      x: (event.clientX - rect.left) / scale,
      y: (event.clientY - rect.top) / scale,
    };
  }, [scaleRef, treeRef]);

  const toggleBulkMoveMode = useCallback(() => {
    if (!canEditAll) return;
    setBulkMoveMode((current) => {
      const next = !current;
      setBulkSelectionRect(null);
      if (!next) setSelectedDisplayNodeIds(new Set());
      return next;
    });
  }, [canEditAll]);

  const beginBulkSelection = useCallback((event) => {
    if (!bulkMoveMode || !canEditAll || (event.button != null && event.button !== 0)) return;
    if (event.target?.closest?.(".fte-personCard, .fte-coupleCard, .fte-lineControl, .fte-canvasTitle, button, input, textarea, select")) return;

    event.preventDefault();
    event.stopPropagation();
    const start = canvasPointFromEvent(event);
    const preview = dragPreview(setBulkSelectionRect);
    setBulkSelectionRect({ x: start.x, y: start.y, width: 0, height: 0 });

    const handleMove = (moveEvent) => {
      moveEvent.preventDefault();
      const current = canvasPointFromEvent(moveEvent);
      const rect = normalizeSelectionRect(start, current);
      preview.schedule(rect);
    };

    const handleUp = (upEvent) => {
      window.removeEventListener("pointermove", handleMove);
      window.removeEventListener("pointerup", handleUp);
      const end = canvasPointFromEvent(upEvent);
      const rect = normalizeSelectionRect(start, end);
      preview.cancel();
      setBulkSelectionRect(null);

      if (rect.width < 8 && rect.height < 8) {
        setSelectedDisplayNodeIds(new Set());
        return;
      }

      const selectedNodes = displayNodes.filter((node) =>
        nodeIntersectsRect(node, rect) && asArray(node.personIds).some((personId) => canEditPerson(personId)),
      );
      setSelectedDisplayNodeIds(new Set(selectedNodes.map((node) => node.id)));
      const count = selectedNodes.length;
      if (!count) return setStatus(t("tree.messages.bulkEmpty"));
      setStatus(t(count === 1 ? "tree.messages.bulkSelectedOne" : "tree.messages.bulkSelected", { count }));
    };

    window.addEventListener("pointermove", handleMove, { passive: false });
    window.addEventListener("pointerup", handleUp);
  }, [bulkMoveMode, canEditAll, canEditPerson, canvasPointFromEvent, displayNodes, setStatus, t]);

  return {
    bulkMoveMode, bulkSelectionRect, selectedDisplayNodeIds, setSelectedDisplayNodeIds, toggleBulkMoveMode,
    beginBulkSelection,
  };
}
