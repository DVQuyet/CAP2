import { useCallback, useEffect, useMemo, useRef } from "react";
import { motionMs } from "../utils/tree-editor/treeFlash";
import { fitTreeViewport } from "../model/viewportFit.js";
import { GENERATION_LANE_GUTTER } from "../model/editorGeometry.js";
import { useTreeFullscreen } from "./useTreeEditorView.js";

export function useEditorFit(editor, view, scene, layout, title, drag) {
  const { clan, loading } = editor;
  const { viewportRef, transformApiRef, transformReady, treeFullscreen, isTreeMobile } = view;
  const { accountPersonId, treeViewMode, displayNodes, displayNodeByPersonId, generationLanes } = scene;
  const { treeStyle } = layout;
  const { draggingTitleLabel } = title;
  const { draggingLineId, draggingId } = drag;
  const lastAutoFitKeyRef = useRef("");

  const autoFitSignature = useMemo(() => (
    [
      clan?.id || "default",
      treeViewMode.mode,
      treeViewMode.rootPersonId || "all",
      treeStyle.cardOrientation,
      isTreeMobile ? "mobile" : "desktop",
      treeFullscreen ? "fullscreen" : "inline",
      displayNodes.map((node) => node.id).sort().join(","),
    ].join(":")
  ), [clan?.id, displayNodes, isTreeMobile, treeFullscreen, treeStyle.cardOrientation, treeViewMode.mode, treeViewMode.rootPersonId]);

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
      focusNode: initial ? displayNodeByPersonId.get(treeViewMode.rootPersonId || accountPersonId) : undefined,
    });
    api.setTransform(x, y, scale, motionMs(duration));
    return scale;
  }, [
    accountPersonId, displayNodeByPersonId, displayNodes, generationLanes.length, isTreeMobile,
    transformApiRef, treeStyle.fontSize, treeViewMode.rootPersonId, viewportRef,
  ]);

  useEffect(() => {
    if (!transformReady || loading || !displayNodes.length || draggingId !== null || draggingLineId !== null || draggingTitleLabel) return undefined;
    if (lastAutoFitKeyRef.current === autoFitSignature) return undefined;

    let verifyTimer = 0;
    const timer = window.setTimeout(() => {
      const targetScale = fitTreeToScreen(isTreeMobile ? 0 : 360, { initial: isTreeMobile });
      if (!targetScale) return;
      lastAutoFitKeyRef.current = autoFitSignature;
      if (isTreeMobile) return;
      // Nếu hoạt ảnh chưa tới đích thì đặt thẳng.
      verifyTimer = window.setTimeout(() => {
        const scale = transformApiRef.current?.state?.scale;
        if (Number.isFinite(scale) && Math.abs(scale - targetScale) > 0.01) fitTreeToScreen(0);
      }, 520);
    }, 90);

    return () => {
      window.clearTimeout(timer);
      window.clearTimeout(verifyTimer);
    };
  }, [
    autoFitSignature, displayNodes.length, draggingId, draggingLineId, draggingTitleLabel, fitTreeToScreen,
    isTreeMobile, loading, transformApiRef, transformReady,
  ]);

  const toggleTreeFullscreen = useTreeFullscreen(view, fitTreeToScreen);

  return { fitTreeToScreen, toggleTreeFullscreen };
}
