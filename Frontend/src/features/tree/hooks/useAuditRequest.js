import { useCallback, useLayoutEffect, useMemo } from "react";
import useAsyncData from "../../../shared/hooks/useAsyncData";
import { createAuditRequest } from "../utils/tree-editor/auditRequest.js";

// useAsyncData có hủy request: đóng hộp kiểm tra hoặc bấm chạy lại thì yêu cầu cũ bị hủy thật.
export function useAuditRequest(loader, options) {
  const request = useMemo(() => createAuditRequest(loader), [loader]);
  useLayoutEffect(() => request.attach(), [request]);
  const { reload: startReload, ...state } = useAsyncData(request.run, options);
  const reload = useCallback(() => {
    request.cancel();
    startReload();
  }, [request, startReload]);
  return { ...state, reload };
}
