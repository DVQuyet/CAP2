import { useCallback, useState } from "react";
import { friendlyErrorMessage } from "../../../shared/utils/friendlyError";
import { fetchClanBilling, loadInitialBilling } from "../model/initialBilling.js";
import useAsyncData from "../../../shared/hooks/useAsyncData.js";
import { getCurrentUserRole } from "../model/billingRole.js";

export default function useBillingData(t) {
  const [clanId, setClanId] = useState(null);
  const [adminClans, setAdminClans] = useState([]);
  const [billing, setBilling] = useState(null);
  const [plans, setPlans] = useState([]);
  const [payments, setPayments] = useState([]);
  const [billingLoading, setBillingLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [paymentDialog, setPaymentDialog] = useState(null);
  const [selectedPayment, setSelectedPayment] = useState(null);

  const currentRole = getCurrentUserRole();
  const isAdmin = currentRole === "admin";
  const loadInitial = useCallback(() => loadInitialBilling(isAdmin), [isAdmin]);
  const { data: initial, loading, error: initialError } = useAsyncData(loadInitial);
  const [initialApplied, setInitialApplied] = useState(null);

  const applyBilling = (bundle) => {
    setPlans(bundle.plans);
    setBilling(bundle.billing);
    setPayments(bundle.payments);
    if (bundle.error) setMessage(friendlyErrorMessage(bundle.error, t));
  };

  // Trả gói dữ liệu vừa tải (null khi lỗi) để nơi gọi dùng ngay, không phải chờ lần render sau.
  const loadBillingForClan = async (targetClanId) => {
    if (!targetClanId) {
      setBilling(null);
      setPayments([]);
      return null;
    }

    try {
      setBillingLoading(true);
      setMessage("");
      const bundle = await fetchClanBilling(targetClanId);
      applyBilling(bundle);
      return bundle;
    } catch (error) {
      console.error("loadBillingForClan error:", error);
      setBilling(null);
      setPayments([]);
      setMessage(friendlyErrorMessage(error, t));
      return null;
    } finally {
      setBillingLoading(false);
    }
  };

  // Lần tải đầu đi qua useAsyncData; kết quả được chép vào state lúc render (không setState trong effect).
  const outcome = initialError || initial;
  if (outcome && outcome !== initialApplied) {
    setInitialApplied(outcome);
    if (initialError) {
      setMessage(friendlyErrorMessage(initialError, t));
    } else {
      if (initial.clans) setAdminClans(initial.clans);
      setClanId(initial.clanId);
      if (initial.bundle) applyBilling(initial.bundle);
      if (initial.noticeKey) setMessage(t(initial.noticeKey));
    }
  }

  const handleClanChange = async (event) => {
    const nextClanId = event.target.value;

    setClanId(nextClanId);
    setPaymentDialog(null);
    setSelectedPayment(null);

    await loadBillingForClan(nextClanId);
  };

  return {
    clanId, adminClans, isAdmin, billing, plans, setPlans, payments, billingLoading,
    message, setMessage, paymentDialog, setPaymentDialog, selectedPayment, setSelectedPayment,
    loading, handleClanChange, loadBillingForClan,
  };
}
