import { useCallback } from "react";
import { flushSync } from "react-dom";
import { resolveDragThreshold } from "../model/touchDrag.js";
import { usePointerDrag } from "./usePointerDrag.js";

// Vị trí thẻ đặt bằng transform; kéo bằng ref + requestAnimationFrame (không setState trong pointermove).
export const nodeTransform = (x, y) => `translate(${Math.round(Number(x) || 0)}px, ${Math.round(Number(y) || 0)}px)`;

export function useNodeDrag({ scaleRef, snap, canvasRef }) {
  const track = usePointerDrag();
  return useCallback((event, { targets = [], threshold = 0, onStart, onEnd }) => {
    const startX = event.clientX;
    const startY = event.clientY;
    const canvas = canvasRef?.current;
    const effectiveThreshold = resolveDragThreshold(event.pointerType, threshold);
    let started = false;
    let painted = false;
    let frame = null;
    let deltaX = 0;
    let deltaY = 0;
    const paint = () => {
      frame = null;
      if (!painted) { painted = true; onStart?.(); }
      targets.forEach((target) => { if (target.element) target.element.style.transform = nodeTransform(target.x + deltaX, target.y + deltaY); });
    };
    const cleanup = () => {
      if (frame !== null) window.cancelAnimationFrame(frame);
      canvas?.classList.remove("is-nodeDragging");
      targets.forEach((target) => { if (target.element) target.element.style.transform = nodeTransform(target.x, target.y); });
    };
    const handleMove = (moveEvent) => {
      moveEvent.preventDefault();
      const screenX = moveEvent.clientX - startX;
      const screenY = moveEvent.clientY - startY;
      if (!started) {
        if (Math.hypot(screenX, screenY) < effectiveThreshold) return;
        started = true;
        canvas?.classList.add("is-nodeDragging");
      }
      const scale = scaleRef.current || 1;
      deltaX = snap(screenX / scale);
      deltaY = snap(screenY / scale);
      if (frame === null) frame = window.requestAnimationFrame(paint);
    };
    track(event, {
      move: handleMove,
      cleanup,
      up: () => flushSync(() => onEnd?.({ moved: started, deltaX, deltaY })),
      cancel: () => flushSync(() => onEnd?.({ moved: false, deltaX: 0, deltaY: 0, cancelled: true })),
    });
  }, [canvasRef, scaleRef, snap, track]);
}
