import { useCallback, useLayoutEffect, useRef } from "react";
import { flashTreeCard } from "../utils/tree-editor/treeFlash.js";

export function useTreeFlash() {
  const stop = useRef(null);
  useLayoutEffect(() => () => stop.current?.(), []);
  return useCallback((id) => {
    stop.current?.();
    stop.current = flashTreeCard(id);
  }, []);
}

// Một thao tác mới thay thế thao tác đang chờ, kể cả bước nháy thẻ sau khi căn giữa.
export function useTreeTimeout() {
  const timer = useRef(null);
  useLayoutEffect(() => () => window.clearTimeout(timer.current), []);
  return useCallback((callback, delay) => {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      timer.current = null;
      callback();
    }, delay);
  }, []);
}
