import { useCallback } from "react";
import { flushSync } from "react-dom";
import { resolveDragThreshold } from "../model/touchDrag.js";

// Vị trí thẻ đặt bằng transform; kéo bằng ref + requestAnimationFrame (không setState trong pointermove).
export const nodeTransform = (x, y) => `translate(${Math.round(Number(x) || 0)}px, ${Math.round(Number(y) || 0)}px)`;

export function useNodeDrag({ scaleRef, snap, canvasRef }) {
  return useCallback((event, { targets = [], threshold = 0, onStart, onEnd }) => {
    const startX = event.clientX;
    const startY = event.clientY;
    const pointerId = event.pointerId;
    const effectiveThreshold = resolveDragThreshold(event.pointerType, threshold);
    let started = false;
    let painted = false;
    let frame = 0;
    let deltaX = 0;
    let deltaY = 0;
    const paint = () => {
      frame = 0;
      if (!painted) { painted = true; onStart?.(); }
      targets.forEach((target) => { if (target.element) target.element.style.transform = nodeTransform(target.x + deltaX, target.y + deltaY); });
    };
    const cleanup = () => {
      window.removeEventListener("pointermove", handleMove);
      window.removeEventListener("pointerup", handleUp);
      window.removeEventListener("pointercancel", handleCancel);
      window.removeEventListener("pointerdown", handleSecondaryTouch);
      if (frame) window.cancelAnimationFrame(frame);
      canvasRef?.current?.classList.remove("is-nodeDragging");
      targets.forEach((target) => { if (target.element) target.element.style.transform = nodeTransform(target.x, target.y); });
    };
    const handleMove = (moveEvent) => {
      if (pointerId != null && moveEvent.pointerId !== pointerId) return;
      moveEvent.preventDefault();
      const screenX = moveEvent.clientX - startX;
      const screenY = moveEvent.clientY - startY;
      if (!started) {
        if (Math.hypot(screenX, screenY) < effectiveThreshold) return;
        started = true;
        canvasRef?.current?.classList.add("is-nodeDragging");
      }
      const scale = scaleRef.current || 1;
      deltaX = snap(screenX / scale);
      deltaY = snap(screenY / scale);
      if (!frame) frame = window.requestAnimationFrame(paint);
    };
    const handleUp = (upEvent) => {
      if (pointerId != null && upEvent?.pointerId !== pointerId) return;
      cleanup();
      flushSync(() => onEnd?.({ moved: started, deltaX, deltaY }));
    };
    const handleCancel = () => {
      cleanup();
      flushSync(() => onEnd?.({ moved: false, deltaX: 0, deltaY: 0, cancelled: true }));
    };
    const handleSecondaryTouch = (downEvent) => {
      if (pointerId != null && downEvent.pointerId !== pointerId) handleCancel();
    };
    window.addEventListener("pointermove", handleMove, { passive: false });
    window.addEventListener("pointerup", handleUp);
    window.addEventListener("pointercancel", handleCancel);
    window.addEventListener("pointerdown", handleSecondaryTouch);
  }, [canvasRef, scaleRef, snap]);
}
