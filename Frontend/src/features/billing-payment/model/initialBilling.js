import { getBillingPlans, getClanBilling, getClanPayments } from "../../../api/billingService";
import { getStats, getManagerTree } from "../../../api/managerService";
import { getAdminClans } from "../../../api/adminService";
import { normalizeClansResponse, resolveClanIdFromResponse } from "./clanResolve.js";

// Tải độc lập: lỗi billing/thanh toán không làm trống danh sách gói (vẫn chọn được gói để nâng cấp).
export async function fetchClanBilling(clanId) {
  const [plansResult, billingResult, paymentsResult] = await Promise.allSettled([
    getBillingPlans(),
    getClanBilling(clanId),
    getClanPayments(clanId),
  ]);
  const firstError = [billingResult, plansResult, paymentsResult].find((result) => result.status === "rejected");
  return {
    plans: plansResult.status === "fulfilled" ? plansResult.value?.plans || [] : [],
    billing: billingResult.status === "fulfilled" ? billingResult.value?.billing || null : null,
    payments: paymentsResult.status === "fulfilled" ? paymentsResult.value?.payments || [] : [],
    error: firstError ? firstError.reason : null,
  };
}

// Lần tải đầu: tìm clan (admin lấy clan đầu tiên), rồi tải gói + thanh toán của clan đó.
// noticeKey là khoá i18n khi không xác định được clan.
export async function loadInitialBilling(isAdmin) {
  let clans = null;
  let clanId;
  if (isAdmin) {
    clans = normalizeClansResponse(await getAdminClans("all"));
    clanId = clans[0]?.id || null;
  } else {
    const [statsResult, treeResult] = await Promise.all([
      getStats().catch(() => null),
      getManagerTree().catch(() => null),
    ]);
    clanId = resolveClanIdFromResponse(statsResult, treeResult) || localStorage.getItem("clan_id");
  }
  if (!clanId) {
    const noticeKey = isAdmin ? "billingPayment.messages.noClans" : "billingPayment.messages.unknownClan";
    return { clans, clanId: null, bundle: null, noticeKey };
  }
  return { clans, clanId, bundle: await fetchClanBilling(clanId), noticeKey: null };
}
