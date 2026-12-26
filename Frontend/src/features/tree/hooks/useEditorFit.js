import { useCallback, useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { motionMs } from "../utils/tree-editor/treeFlash";
import { fitTreeViewport } from "../model/viewportFit.js";
import { anchorShift } from "../model/viewportFocus.js";
import { GENERATION_LANE_GUTTER } from "../model/editorGeometry.js";
import { rescaleAroundCenter } from "../model/viewMemory.js";
import { useTreeFullscreen } from "./useTreeEditorView.js";
import { useTreeViewMemory } from "./useTreeViewMemory.js";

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

// Chữ ký các thứ do người dùng đổi (dòng họ, kiểu xem, nhánh thu gọn...): đổi thì cây tự canh lại.
function useAutoFitSignature(editor, view, scene, layout) {
  const { clan } = editor;
  const { treeFullscreen, isTreeMobile } = view;
  const { treeViewMode } = scene;
  const { treeStyle } = layout;
  const { collapsedIds, hiddenAncestorIds, revealIds } = treeViewMode;
  return useMemo(() => (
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
}

export function useEditorFit(editor, view, scene, layout, title, drag) {
  const { loading } = editor;
  const { viewportRef, transformApiRef, transformReady, autoFit, isTreeMobile } = view;
  const { accountPersonId, treeViewMode, displayNodes, displayNodeByPersonId, generationLanes } = scene;
  const { treeStyle } = layout;
  const { draggingTitleLabel } = title;
  const { draggingLineId, draggingId } = drag;
  const viewMemory = useTreeViewMemory(editor, view);
  const { noteFit } = viewMemory;
  const autoFitSignature = useAutoFitSignature(editor, view, scene, layout);
  useLayoutEffect(() => autoFit.track(autoFitSignature, displayNodes.length), [autoFit, autoFitSignature, displayNodes.length]);
  useKeepView(editor, view, scene);

  const fitTreeToScreen = useCallback((duration = 320, { initial, fitAll, savedScale } = {}) => {
    const api = transformApiRef.current;
    const viewport = viewportRef.current;
    if (!api?.setTransform || !viewport || !displayNodes.length) return false;
    const rect = viewport.getBoundingClientRect();
    if (!rect.width || !rect.height) return false;

    const fitted = fitTreeViewport(displayNodes, rect, {
      mobile: isTreeMobile, fitAll,
      laneGutter: generationLanes.length ? GENERATION_LANE_GUTTER : 0,
      fontSize: initial ? treeStyle.fontSize : undefined,
      focusNode: initial || !isTreeMobile
        ? displayNodeByPersonId.get(treeViewMode.toggledId) || displayNodeByPersonId.get(treeViewMode.rootPersonId || accountPersonId) : undefined,
    });
    noteFit(fitted.scale);
    // Mở lại cây: canh như thường rồi về đúng mức thu phóng đã nhớ của người này, giữ điểm giữa khung.
    const { x, y, scale } = savedScale ? rescaleAroundCenter(fitted, rect, savedScale) : fitted;
    api.setTransform(x, y, scale, motionMs(duration));
    return scale;
  }, [
    accountPersonId, displayNodeByPersonId, displayNodes, generationLanes.length, isTreeMobile, noteFit,
    transformApiRef, treeStyle.fontSize, treeViewMode.rootPersonId, treeViewMode.toggledId, viewportRef,
  ]);

  useEffect(() => {
    if (!transformReady || loading || !displayNodes.length || draggingId !== null || draggingLineId !== null || draggingTitleLabel) return undefined;
    if (!autoFit.needsFit()) return undefined;
    const replaced = autoFit.begin();

    let verifyTimer = 0;
    const timer = window.setTimeout(() => {
      if (replaced()) return;
      const savedScale = viewMemory.savedScale();
      const targetScale = fitTreeToScreen(isTreeMobile || savedScale ? 0 : 360, { initial: isTreeMobile, savedScale });
      if (!targetScale) return;
      viewMemory.markRestored();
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
    isTreeMobile, loading, transformApiRef, transformReady, viewMemory,
  ]);

  const toggleTreeFullscreen = useTreeFullscreen(view, fitTreeToScreen);

  return { fitTreeToScreen, toggleTreeFullscreen };
}
