import { useCallback, useRef, useState } from "react";
import { DEFAULT_TREE_TITLE_LABEL, normalizeTreeTitleLabel } from "../utils/tree-editor/treeStyle.js";
import { dragPreview } from "../utils/tree-editor/dragPreview.js";
import { restorePreview } from "../utils/tree-editor/pointerDrag.js";
import { usePointerDrag } from "./usePointerDrag.js";

export function useTreeTitle(editor, view, layout) {
  const { canEditAll } = editor;
  const { scaleRef } = view;
  const { treeTitleLabel, setTreeTitleLabel } = layout;
  const track = usePointerDrag();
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
    if (!canEditAll || event.isPrimary === false || event.button !== 0) return;
    if (event.target?.closest?.("button, input")) return;
    event.preventDefault();
    event.stopPropagation();
    const { currentTarget: element, pointerId, clientX, clientY } = event;
    let painted;
    const preview = dragPreview((patch) => { painted = patch; updateTreeTitleLabel(patch); });
    const move = (moveEvent) => {
      if (moveEvent.pointerId !== pointerId) return;
      moveEvent.preventDefault();
      moveEvent.stopPropagation();
      const scale = scaleRef.current || 1;
      // Chuẩn hóa trước khi vẽ để lúc hủy so được đúng giá trị đã vẽ tạm.
      const { x, y } = normalizeTreeTitleLabel({
        x: treeTitleLabel.x + (moveEvent.clientX - clientX) / scale,
        y: treeTitleLabel.y + (moveEvent.clientY - clientY) / scale,
      });
      preview.schedule({ x, y });
    };
    element.setPointerCapture?.(pointerId);
    const drag = track(event, {
      move,
      cleanup(committed) {
        if (committed) preview.flush();
        else preview.cancel();
        titleDragRef.current = null;
        if (element.hasPointerCapture?.(pointerId)) element.releasePointerCapture(pointerId);
      },
      up: () => setDraggingTitleLabel(false),
      cancel() {
        if (painted) setTreeTitleLabel((current) => restorePreview(current, treeTitleLabel, painted));
        setDraggingTitleLabel(false);
      },
    });
    titleDragRef.current = { move, finish: drag.finish, pointerId };
    setDraggingTitleLabel(true);
  }, [canEditAll, scaleRef, setTreeTitleLabel, track, treeTitleLabel, updateTreeTitleLabel]);

  // Con trỏ bị giữ (capture) trên tiêu đề nên React nhận trước và chặn nổi bọt; window chỉ là đường dự phòng.
  const moveTreeTitleDrag = useCallback((event) => titleDragRef.current?.move(event), []);

  const endTreeTitleDrag = useCallback((event) => {
    const drag = titleDragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    event.preventDefault();
    event.stopPropagation();
    drag.finish(event);
  }, []);

  return {
    draggingTitleLabel, updateTreeTitleLabel, resizeTreeTitleLabel, resetTreeTitleLabel, beginTreeTitleDrag,
    moveTreeTitleDrag, endTreeTitleDrag,
  };
}
