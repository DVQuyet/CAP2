import { useCallback, useRef, useState } from "react";
import { DEFAULT_TREE_TITLE_LABEL, normalizeTreeTitleLabel } from "../utils/tree-editor/treeStyle.js";
import { dragPreview } from "../utils/tree-editor/dragPreview.js";

export function useTreeTitle(editor, view, layout) {
  const { canEditAll } = editor;
  const { scaleRef } = view;
  const { treeTitleLabel, setTreeTitleLabel } = layout;
  const titleDragRef = useRef(null);

  const [draggingTitleLabel, setDraggingTitleLabel] = useState(false);

  const updateTreeTitleLabel = useCallback((patch) => {
    setTreeTitleLabel((current) => normalizeTreeTitleLabel({ ...current, ...patch }));
  }, [setTreeTitleLabel]);

  const resizeTreeTitleLabel = useCallback((delta) => {
    if (!canEditAll) return;
    updateTreeTitleLabel({ fontSize: (Number(treeTitleLabel.fontSize) || DEFAULT_TREE_TITLE_LABEL.fontSize) + delta });
  }, [canEditAll, treeTitleLabel.fontSize, updateTreeTitleLabel]);

  const resetTreeTitleLabel = useCallback(() => {
    if (!canEditAll) return;
    updateTreeTitleLabel({ ...DEFAULT_TREE_TITLE_LABEL });
  }, [canEditAll, updateTreeTitleLabel]);

  const beginTreeTitleDrag = useCallback((event) => {
    if (!canEditAll || event.button !== 0) return;
    if (event.target?.closest?.("button, input")) return;
    event.preventDefault();
    event.stopPropagation();
    titleDragRef.current = {
      pointerId: event.pointerId,
      preview: dragPreview(updateTreeTitleLabel),
      startX: event.clientX,
      startY: event.clientY,
      originX: Number(treeTitleLabel.x) || 0,
      originY: Number(treeTitleLabel.y) || 0,
    };
    event.currentTarget.setPointerCapture?.(event.pointerId);
    setDraggingTitleLabel(true);
  }, [canEditAll, treeTitleLabel.x, treeTitleLabel.y, updateTreeTitleLabel]);

  const moveTreeTitleDrag = useCallback((event) => {
    const drag = titleDragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    event.preventDefault();
    event.stopPropagation();
    const scale = scaleRef.current || 1;
    drag.preview.schedule({
      x: drag.originX + (event.clientX - drag.startX) / scale,
      y: drag.originY + (event.clientY - drag.startY) / scale,
    });
  }, [scaleRef]);

  const endTreeTitleDrag = useCallback((event) => {
    const drag = titleDragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    event.preventDefault();
    event.stopPropagation();
    drag.preview.flush();
    titleDragRef.current = null;
    setDraggingTitleLabel(false);
  }, []);

  return {
    draggingTitleLabel, updateTreeTitleLabel, resizeTreeTitleLabel, resetTreeTitleLabel, beginTreeTitleDrag,
    moveTreeTitleDrag, endTreeTitleDrag,
  };
}
