import { useState } from "react";
import { useTranslation } from "react-i18next";
import { uploadImage } from "../../../api/mediaUpload";
import { apiRequest } from "../../../services/api";
import { todayIsoDate } from "../../../shared/utils/dateFormat";
import useAsyncData from "../../../shared/hooks/useAsyncData";
import useDelayedAction from "../../../shared/hooks/useDelayedAction";
import useRequestScope from "../../../shared/hooks/useRequestScope";
import { notify } from "../../../shared/utils/toast";
import { friendlyErrorMessage } from "../../../shared/utils/friendlyError";
import { amountInputValue } from "../model/fundLogic.js";
import { paymentMethods } from "../model/memberFund.js";

const EMPTY_FUND = { campaigns: [], transactions: [] };

async function fetchMemberFund() {
  const campData = await apiRequest("/api/member/fund/campaigns");
  const txData = await apiRequest("/api/member/fund/transactions");
  return { campaigns: campData.campaigns, transactions: txData.transactions };
}

const CLOSE_AFTER_MS = 2500; // đủ để đọc lời cảm ơn
const EMPTY_GENERAL = { amount: "", note: "", method: paymentMethods.cash };

// Báo nộp một đợt thu. Mỗi lần mở hộp là một phạm vi: ảnh bill, kết quả gửi và hẹn giờ đóng của lần mở trước
// không đụng tới hộp đang mở.
function usePayReport(t, loadData) {
  const [selectedCampaign, setSelectedCampaign] = useState(null); // null = hộp đang đóng
  const [formData, setFormData] = useState({ amount: "", note: "", method: paymentMethods.transfer, evidence_media_id: null });
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [successMsg, setSuccessMsg] = useState("");
  const { scope, isCurrent } = useRequestScope(selectedCampaign);
  const closeLater = useDelayedAction(Boolean(selectedCampaign));

  const openPayModal = async (campaign) => {
    try {
      const details = await apiRequest(`/api/member/fund/campaigns/${campaign.id}`);
      setSelectedCampaign(details);
      setFormData({
        amount: amountInputValue(details.campaign.amount_per_member),
        note: `${t("fund.member.form.contributionNote")} ${details.campaign.name}`,
        method: paymentMethods.transfer,
        evidence_media_id: null
      });
      setUploading(false);
      setSubmitting(false);
      setSuccessMsg("");
    } catch {
      notify(t("fund.member.messages.loadCampaignDetailError"));
    }
  };

  const closePayModal = () => setSelectedCampaign(null);

  const handleUploadBill = async (e) => {
    const file = e.target.files[0];
    e.target.value = ""; // chọn lại đúng tệp vừa lỗi vẫn nhận
    if (!file) return;
    setUploading(true);
    try {
      const { mediaId } = await uploadImage(file, { usageType: "other" });
      if (isCurrent(scope)) setFormData(prev => ({ ...prev, evidence_media_id: mediaId }));
    } catch (error) {
      if (isCurrent(scope)) notify(friendlyErrorMessage(error, t));
    } finally {
      if (isCurrent(scope)) setUploading(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await apiRequest("/api/member/fund/report-payment", {
        method: "POST",
        body: JSON.stringify({ ...formData, campaign_id: selectedCampaign.campaign.id })
      });
      loadData();
      if (!isCurrent(scope)) return;
      setSuccessMsg(t("fund.member.messages.reportSuccess"));
      closeLater(closePayModal, CLOSE_AFTER_MS);
    } catch (error) {
      notify(friendlyErrorMessage(error, t));
    } finally {
      if (isCurrent(scope)) setSubmitting(false);
    }
  };

  return {
    selectedCampaign, openPayModal, closePayModal, formData, setFormData,
    uploading, submitting, successMsg, handleUploadBill, handleSubmit
  };
}

function useVoluntaryContribution(t, loadData) {
  const [showGeneralForm, setShowGeneralForm] = useState(false);
  const [generalData, setGeneralData] = useState(EMPTY_GENERAL);
  const [generalSubmitting, setGeneralSubmitting] = useState(false);
  const [generalSuccess, setGeneralSuccess] = useState("");
  const { scope, isCurrent } = useRequestScope(showGeneralForm);
  const closeLater = useDelayedAction(showGeneralForm);

  const toggleGeneralForm = (open) => {
    setShowGeneralForm(open);
    setGeneralSuccess("");
  };

  const handleGeneralSubmit = async (e) => {
    e.preventDefault();
    setGeneralSubmitting(true);
    try {
      await apiRequest("/api/member/fund/income", {
        method: "POST",
        body: JSON.stringify({ ...generalData, date: todayIsoDate() })
      });
      setGeneralData(EMPTY_GENERAL); // đã ghi nhận: mở lại không còn số cũ để gửi lần nữa
      loadData();
      if (!isCurrent(scope)) return;
      setGeneralSuccess(t("fund.member.messages.generalSuccess"));
      closeLater(() => toggleGeneralForm(false), CLOSE_AFTER_MS);
    } catch (error) {
      notify(friendlyErrorMessage(error, t));
    } finally {
      setGeneralSubmitting(false);
    }
  };

  return {
    showGeneralForm, setShowGeneralForm: toggleGeneralForm, generalData, setGeneralData,
    generalSubmitting, generalSuccess, handleGeneralSubmit
  };
}

export default function useMemberFund() {
  const { t } = useTranslation();
  const { data: fundData, loading, error: loadError, reload: loadData } = useAsyncData(fetchMemberFund, {
    initialData: EMPTY_FUND,
  });
  const { campaigns, transactions } = fundData;
  // Filter main ledger for members
  const mainLedgerTransactions = transactions.filter(tx => {
    if (tx.status !== 'approved') return false;
    if (tx.type === 'expense') return true;
    const isCampaignIncome = !!tx.campaign_name;
    const isVoluntaryIncome = tx.note && tx.note.toLowerCase().includes('đóng góp tự nguyện');
    return !isCampaignIncome && !isVoluntaryIncome;
  });
  const [selectedTransaction, setSelectedTransaction] = useState(null);
  const pay = usePayReport(t, loadData);
  const voluntary = useVoluntaryContribution(t, loadData);

  return {
    t, campaigns, loading, loadError, loadData, mainLedgerTransactions,
    selectedTransaction, setSelectedTransaction, ...pay, ...voluntary
  };
}
