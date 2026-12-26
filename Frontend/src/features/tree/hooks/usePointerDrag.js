import { useCallback, useLayoutEffect, useRef } from "react";
import { trackPointer } from "../utils/tree-editor/pointerDrag.js";

export function usePointerDrag() {
  const active = useRef(null);
  useLayoutEffect(() => () => active.current?.dispose(), []);
  return useCallback((event, handlers) => {
    active.current?.abort();
    active.current = trackPointer(window, event.pointerId, {
      ...handlers,
      cleanup(committed) {
        active.current = null;
        handlers.cleanup?.(committed);
      },
    });
    return active.current;
  }, []);
}
