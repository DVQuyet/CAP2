import { useEffect, useRef, useState } from "react";
import { useTreeViewport } from "./useTreeViewport";
import { TREE_DISPLAY_MODE } from "../utils/tree-editor/treeDisplayConfig.js";
import { useTreeTimeout } from "./useTreeTimeout.js";
import { createAutoFitGuard } from "../utils/tree-editor/autoFitGuard.js";

const TREE_MOBILE_QUERY = "(max-width: 760px)";
// Hệ số phóng chữ = FAR_ZOOM_TEXT_TARGET / zoom, để tên trên màn hình luôn khoảng 9px trở lên.
const FAR_ZOOM_TEXT_TARGET = 0.66;

function useMobilePanel() {
  const [isTreeMobile, setIsTreeMobile] = useState(() => (
    typeof window !== "undefined" && window.matchMedia(TREE_MOBILE_QUERY).matches
  ));
  const [mobileTreePanel, setMobileTreePanel] = useState(null);

  useEffect(() => {
    if (typeof window === "undefined") return undefined;

    const mediaQuery = window.matchMedia(TREE_MOBILE_QUERY);
    const syncMobileState = (event) => {
      setIsTreeMobile(event.matches);
      if (!event.matches) setMobileTreePanel(null);
    };

    syncMobileState(mediaQuery);
    mediaQuery.addEventListener?.("change", syncMobileState);

    return () => {
      mediaQuery.removeEventListener?.("change", syncMobileState);
    };
  }, []);

  return { isTreeMobile, mobileTreePanel, setMobileTreePanel };
}

export function useTreeEditorView(initialDisplayMode = TREE_DISPLAY_MODE.DETAIL) {
  const treeRef = useRef(null);
  const viewportRef = useRef(null);
  const transformApiRef = useRef(null);
  const [autoFit] = useState(createAutoFitGuard);

  // Mức zoom trong ref + biến CSS ghi thẳng lên canvas; state chỉ đổi khi qua ngưỡng hoặc cửa sổ vẽ dời.
  const scaleRef = useRef(0.85);
  const laneLabelsRef = useRef(null);
  const { zoomLevel, renderWindow, syncView, scaleStore } = useTreeViewport({
    scaleRef, canvasRef: treeRef, laneLabelsRef, viewportRef, initialScale: 0.85, farZoomTextTarget: FAR_ZOOM_TEXT_TARGET,
  });

  const [transformReady, setTransformReady] = useState(0);

  const [treeDisplayMode, setTreeDisplayMode] = useState(initialDisplayMode);

  const [treeFullscreen, setTreeFullscreen] = useState(false);

  const mobile = useMobilePanel();

  return {
    treeRef, viewportRef, transformApiRef, autoFit, scaleRef, laneLabelsRef, zoomLevel, renderWindow, syncView,
    scaleStore, transformReady, setTransformReady, treeDisplayMode, setTreeDisplayMode, treeFullscreen,
    setTreeFullscreen, ...mobile,
  };
}

export function useTreeFullscreen({ treeFullscreen, setTreeFullscreen }, fitTreeToScreen) {
  const scheduleFit = useTreeTimeout();
  useEffect(() => {
    document.body.classList.toggle("fte-bodyFullscreen", treeFullscreen);

    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        setTreeFullscreen(false);
      }
    };

    if (treeFullscreen) {
      window.addEventListener("keydown", handleKeyDown);
    }

    return () => {
      document.body.classList.remove("fte-bodyFullscreen");
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [treeFullscreen, setTreeFullscreen]);

  return () => {
    setTreeFullscreen((value) => !value);
    scheduleFit(() => fitTreeToScreen(260), 120);
  };
}

export function useCloseMobilePanel(editor, view, dialogs, ai) {
  const { selectedId, couplePersonAction, constraintNotice } = editor;
  const { isTreeMobile, mobileTreePanel, setMobileTreePanel } = view;
  const { dialog, relationDialog, quickCreateDialog, archiveDialogOpen } = dialogs;
  const { genealogyAiOpen } = ai;
  useEffect(() => {
    if (!isTreeMobile || !mobileTreePanel) return;
    if (
      dialog ||
      selectedId ||
      relationDialog ||
      quickCreateDialog ||
      couplePersonAction ||
      archiveDialogOpen ||
      genealogyAiOpen ||
      constraintNotice
    ) {
      setMobileTreePanel(null);
    }
  }, [
    archiveDialogOpen,
    constraintNotice,
    couplePersonAction,
    dialog,
    genealogyAiOpen,
    isTreeMobile,
    mobileTreePanel,
    quickCreateDialog,
    relationDialog,
    selectedId,
    setMobileTreePanel,
  ]);
}
