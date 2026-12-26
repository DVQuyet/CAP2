import { useCallback, useLayoutEffect, useMemo, useRef, useState } from "react";
import { initialRenderWindow, nextRenderWindow, viewRectFromTransform } from "../utils/tree-editor/treeViewport.js";
import { cardMiddleName, cardZoomLevel } from "../model/cardLabels.js";
import { MOBILE_TREE_NAME } from "../model/config.js";
import { titleOverlapsCards } from "../model/mobileViewport.js";
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

// Đọc từ style đã ghi trên thẻ (không đo layout) khi React dựng thẻ; lúc kéo/zoom chỉ dùng lại số này.
function firstCardY(canvas) {
  const tops = [...(canvas?.querySelectorAll(".fte-personCard, .fte-coupleCard") ?? [])]
    .map((card) => Number(/translate(?:3d)?\([^,]+,\s*(-?[\d.]+)px/.exec(card.style.transform)?.[1] ?? NaN))
    .filter(Number.isFinite);
  return tops.length ? Math.min(...tops) : 0;
}

// Mức zoom và vùng nhìn của cây mà không render lại cả trình sửa theo từng khung hình:
// - mức zoom nằm trong ref; biến CSS phụ thuộc zoom ghi thẳng lên phần tử canvas;
// - React chỉ nhận state khi qua ngưỡng mức chi tiết (zoomLevel) hoặc khi cửa sổ vẽ phải dời;
// - nhãn % đọc qua scaleStore (useSyncExternalStore) nên chỉ cụm nút zoom vẽ lại.
// scaleRef do nơi gọi tạo (useRef) vì nhiều hàm kéo/thả đọc mức zoom trực tiếp từ đó.
export function useTreeViewport({ scaleRef, canvasRef, laneLabelsRef, viewportRef, initialScale, farZoomTextTarget }) {
  const listenersRef = useRef(new Set());
  const firstCardYRef = useRef(0);
  const [zoomLevel, setZoomLevel] = useState(() => cardZoomLevel(initialScale));
  // Bắt đầu bằng một cửa sổ cỡ màn hình: để trống thì lần vẽ đầu dựng đủ mọi thẻ của cây rồi mới bỏ đi.
  const [renderWindow, setRenderWindow] = useState(() => initialRenderWindow(initialScale));
  const windowRef = useRef(renderWindow);

  const applyCanvasVars = useCallback(() => {
    const element = canvasRef.current;
    if (!element) return;
    const scale = scaleRef.current || 1;
    // Khi thu nhỏ, phóng chữ trên thẻ để tên vẫn đọc được (thu phóng theo ngữ nghĩa).
    element.style.setProperty("--fte2-zoom-comp", clamp(farZoomTextTarget / scale, 1, 3).toFixed(3));
    element.style.setProperty("--tc-mobile-meta-display", scale * MOBILE_TREE_NAME.metaPx < MOBILE_TREE_NAME.minPx ? "none" : "block");
    element.style.setProperty("--fte-inv-scale", (1 / scale).toFixed(3));
  }, [canvasRef, farZoomTextTarget, scaleRef]);

  // Canvas có thể được gắn lại sau khi tải xong, thẻ đổi theo cửa sổ vẽ.
  useLayoutEffect(() => {
    applyCanvasVars();
    firstCardYRef.current = firstCardY(canvasRef.current);
    // Chỉ bổ sung tên đệm cho nhãn có sẵn khi React dựng thẻ, không đo DOM lúc kéo/zoom.
    if (zoomLevel !== "far" || !canvasRef.current) return;
    for (const label of canvasRef.current.querySelectorAll(".fte-cardCallName")) {
      const middle = cardMiddleName(label.previousElementSibling?.textContent ?? "");
      if (label.dataset.middle !== middle) label.dataset.middle = middle;
    }
  });

  const setScale = useCallback((scale) => {
    const next = Number(scale) || initialScale;
    if (next === scaleRef.current) return;
    scaleRef.current = next;
    applyCanvasVars();
    setZoomLevel(cardZoomLevel(next));
    listenersRef.current.forEach((listener) => listener());
  }, [applyCanvasVars, initialScale, scaleRef]);

  // Gọi với state {scale, positionX, positionY} của thư viện zoom ở mỗi lần biến đổi.
  const syncView = useCallback((state) => {
    if (!state) return;
    setScale(state.scale);
    // Mép trái vùng nhìn theo tọa độ canvas: nhãn "Đời N" dịch theo để luôn thấy khi kéo ngang.
    laneLabelsRef?.current?.style.setProperty("--fte-view-left", String(-(Number(state.positionX) || 0) / Math.max(Number(state.scale) || 1, 0.01)));
    const viewport = viewportRef.current;
    if (!viewport) return;
    // Điện thoại: tiêu đề cây đứng yên trên khung, thẻ trôi tới dưới nó thì ẩn tiêu đề (ghi thẳng DOM, không setState).
    const title = viewport.querySelector(":scope > .fte-canvasTitle");
    if (title) {
      const name = title.querySelector("strong") || title;
      title.toggleAttribute("data-covered", titleOverlapsCards(state, firstCardYRef.current, title.offsetTop + name.offsetTop + name.offsetHeight));
    }
    const view = viewRectFromTransform(state, viewport.clientWidth, viewport.clientHeight);
    // Dưới sàn 1% của viewRectFromTransform, nút vừa màn hình cần vẽ cả cây.
    const next = state.scale < 0.01 ? null : nextRenderWindow(windowRef.current, view);
    if (next === windowRef.current) return;
    windowRef.current = next;
    setRenderWindow(next);
  }, [laneLabelsRef, setScale, viewportRef]);

  const scaleStore = useMemo(() => ({
    get: () => scaleRef.current,
    subscribe: (listener) => {
      listenersRef.current.add(listener);
      return () => listenersRef.current.delete(listener);
    },
  }), [scaleRef]);

  return { zoomLevel, renderWindow, setScale, syncView, scaleStore };
}
