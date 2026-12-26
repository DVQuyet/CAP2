import { useCallback, useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { motionMs } from "../utils/tree-editor/treeFlash";
import { fitTreeViewport } from "../model/viewportFit.js";
import { anchorShift } from "../model/viewportFocus.js";
import { GENERATION_LANE_GUTTER } from "../model/editorGeometry.js";
import { useTreeFullscreen } from "./useTreeEditorView.js";

const idList = (ids) => [...(ids || [])].sort((a, b) => a - b).join(",");

// Tải lại dữ liệu (người khác vừa sửa cây, vừa thêm con...) giữ nguyên chỗ đang xem dù cây được xếp rộng ra.
function useKeepView(editor, view, scene) {
  const { autoLayout, selectedId } = editor;
  const { viewportRef, transformApiRef, autoFit } = view;
  const { displayNodeByPersonId } = scene;
  const previous = useRef({ autoLayout, nodes: displayNodeByPersonId });
  useLayoutEffect(() => {
    const before = previous.current;
    previous.current = { autoLayout, nodes: displayNodeByPersonId };
    const api = transformApiRef.current;
    const viewport = viewportRef.current;
    if (before.autoLayout === autoLayout || !before.nodes.size || !api?.setTransform || !viewport || !autoFit.isSettled()) return;
    const { positionX, positionY, scale } = api.state;
    const center = { x: (viewport.clientWidth / 2 - positionX) / scale, y: (viewport.clientHeight / 2 - positionY) / scale };
    const { dx, dy } = anchorShift(before.nodes, displayNodeByPersonId, center, Number(selectedId));
    if (dx || dy) api.setTransform(positionX - dx * scale, positionY - dy * scale, scale, 0);
  }, [autoFit, autoLayout, displayNodeByPersonId, selectedId, transformApiRef, viewportRef]);
}

export function useEditorFit(editor, view, scene, layout, title, drag) {
  const { clan, loading } = editor;
  const { viewportRef, transformApiRef, transformReady, autoFit, treeFullscreen, isTreeMobile } = view;
  const { accountPersonId, treeViewMode, displayNodes, displayNodeByPersonId, generationLanes } = scene;
  const { treeStyle } = layout;
  const { draggingTitleLabel } = title;
  const { draggingLineId, draggingId } = drag;
  const { collapsedIds, hiddenAncestorIds, revealIds } = treeViewMode;

  const autoFitSignature = useMemo(() => (
    [
      clan?.id || "default",
      treeViewMode.mode,
      treeViewMode.rootPersonId || "all",
      treeStyle.cardOrientation,
      isTreeMobile ? "mobile" : "desktop",
      treeFullscreen ? "fullscreen" : "inline",
      idList(collapsedIds), idList(hiddenAncestorIds), idList(revealIds),
    ].join(":")
  ), [
    clan?.id, collapsedIds, hiddenAncestorIds, isTreeMobile, revealIds, treeFullscreen, treeStyle.cardOrientation,
    treeViewMode.mode, treeViewMode.rootPersonId,
  ]);
  useLayoutEffect(() => autoFit.track(autoFitSignature, displayNodes.length), [autoFit, autoFitSignature, displayNodes.length]);
  useKeepView(editor, view, scene);

  const fitTreeToScreen = useCallback((duration = 320, { initial, fitAll } = {}) => {
    const api = transformApiRef.current;
    const viewport = viewportRef.current;
    if (!api?.setTransform || !viewport || !displayNodes.length) return false;
    const rect = viewport.getBoundingClientRect();
    if (!rect.width || !rect.height) return false;

    const { x, y, scale } = fitTreeViewport(displayNodes, rect, {
      mobile: isTreeMobile, fitAll,
      laneGutter: generationLanes.length ? GENERATION_LANE_GUTTER : 0,
      fontSize: initial ? treeStyle.fontSize : undefined,
      focusNode: initial || !isTreeMobile
        ? displayNodeByPersonId.get(treeViewMode.toggledId) || displayNodeByPersonId.get(treeViewMode.rootPersonId || accountPersonId) : undefined,
    });
    api.setTransform(x, y, scale, motionMs(duration));
    return scale;
  }, [
    accountPersonId, displayNodeByPersonId, displayNodes, generationLanes.length, isTreeMobile,
    transformApiRef, treeStyle.fontSize, treeViewMode.rootPersonId, treeViewMode.toggledId, viewportRef,
  ]);

  useEffect(() => {
    if (!transformReady || loading || !displayNodes.length || draggingId !== null || draggingLineId !== null || draggingTitleLabel) return undefined;
    if (!autoFit.needsFit()) return undefined;
    const replaced = autoFit.begin();

    let verifyTimer = 0;
    const timer = window.setTimeout(() => {
      if (replaced()) return;
      const targetScale = fitTreeToScreen(isTreeMobile ? 0 : 360, { initial: isTreeMobile });
      if (!targetScale) return;
      autoFit.settle();
      if (isTreeMobile) return;
      // Nếu hoạt ảnh chưa tới đích thì đặt thẳng.
      verifyTimer = window.setTimeout(() => {
        const scale = transformApiRef.current?.state?.scale;
        if (!replaced() && Number.isFinite(scale) && Math.abs(scale - targetScale) > 0.01) fitTreeToScreen(0);
      }, 520);
    }, 90);

    return () => {
      window.clearTimeout(timer);
      window.clearTimeout(verifyTimer);
    };
  }, [
    autoFit, autoFitSignature, displayNodes.length, draggingId, draggingLineId, draggingTitleLabel, fitTreeToScreen,
    isTreeMobile, loading, transformApiRef, transformReady,
  ]);

  const toggleTreeFullscreen = useTreeFullscreen(view, fitTreeToScreen);

  return { fitTreeToScreen, toggleTreeFullscreen };
}
