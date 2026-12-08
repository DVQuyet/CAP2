import { useCallback, useEffect, useState } from "react";
import {
  applyDataUpdate,
  initialAsyncState,
  isAsyncLoading,
  runAsyncRequest,
} from "../utils/asyncData.js";

// Tải dữ liệu cho trang. `loader` phải ổn định (useCallback); đổi loader = tải lại.
// Trả { data, loading, error, reload, setData }. Khi tải lại, data cũ vẫn giữ tới lúc có kết quả.
export default function useAsyncData(loader, { initialData = null, enabled = true } = {}) {
  const [nonce, setNonce] = useState(0);
  const [state, setState] = useState(() => initialAsyncState(initialData));

  useEffect(() => {
    if (!enabled) return undefined;
    let active = true;
    runAsyncRequest({ loader, nonce }, setState, () => active);
    return () => {
      active = false;
    };
  }, [loader, nonce, enabled]);

  const reload = useCallback(() => setNonce((value) => value + 1), []);
  const setData = useCallback((update) => setState((current) => applyDataUpdate(current, update)), []);
  const loading = enabled && isAsyncLoading(state, { loader, nonce });

  return { data: state.data, loading, error: loading ? null : state.error, reload, setData };
}
