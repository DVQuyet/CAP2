import { useCallback } from "react";
import { useAuditRequest } from "./useAuditRequest.js";
import { auditFamilyTreeAPI, getGenealogyPolicyAPI, listRelationOverridesAPI } from "../api";
import { useStableCallback } from "./useStableCallback.js";

// Dữ liệu hộp thoại kiểm tra cây: kết quả kiểm tra, lịch sử xác nhận, quy tắc dòng họ.
// Hộp thoại gắn lại mỗi lần mở nên mỗi lần mở đều tải mới. Lỗi tải lịch sử/quy tắc coi như rỗng.
export default function useGenealogyAuditData(clanId, onAudit) {
  const notifyAudit = useStableCallback(onAudit);

  const loadAudit = useCallback(async (signal) => {
    const result = await auditFamilyTreeAPI(clanId, signal);
    if (!signal.aborted) notifyAudit(result);
    return result;
  }, [clanId, notifyAudit]);

  const loadOverrides = useCallback(
    (signal) => listRelationOverridesAPI(clanId, signal).then((result) => result?.overrides || [], () => []),
    [clanId],
  );

  const loadPolicy = useCallback(
    (signal) => getGenealogyPolicyAPI(clanId, signal).then((result) => result?.policy || null, () => null),
    [clanId],
  );

  const audit = useAuditRequest(loadAudit);
  const overrides = useAuditRequest(loadOverrides, { initialData: [] });
  const policy = useAuditRequest(loadPolicy);

  return {
    audit: audit.data,
    loading: audit.loading,
    error: audit.error,
    reloadAudit: audit.reload,
    overrides: overrides.data,
    policy: policy.data,
    setPolicy: policy.setData,
  };
}
