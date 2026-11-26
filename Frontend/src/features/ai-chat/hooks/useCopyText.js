import { useCallback, useEffect, useRef, useState } from "react";

const RESET_MS = 2000;

// Sao chép một đoạn chữ vào bộ nhớ tạm. status: "idle" | "copied" | "failed"; "copied" tự về "idle" sau 2 giây.
export default function useCopyText() {
  const [status, setStatus] = useState("idle");
  const timerRef = useRef(null);

  useEffect(() => () => window.clearTimeout(timerRef.current), []);

  const copy = useCallback(async (text) => {
    window.clearTimeout(timerRef.current);
    try {
      if (!navigator.clipboard?.writeText) throw new Error("clipboard");
      await navigator.clipboard.writeText(String(text || ""));
      setStatus("copied");
      timerRef.current = window.setTimeout(() => setStatus("idle"), RESET_MS);
    } catch {
      setStatus("failed");
    }
  }, []);

  return { status, copy };
}
