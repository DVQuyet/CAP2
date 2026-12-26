import { useState } from "react";
import { useTranslation } from "react-i18next";
import { uploadImage } from "../../../api/mediaUpload";
import { apiRequest } from "../../../services/api";
import { todayIsoDate } from "../../../shared/utils/dateFormat";
import useAsyncData from "../../../shared/hooks/useAsyncData";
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

function createMemberFundActions({
  t, loadData, selectedCampaign, setSelectedCampaign, formData, setFormData, generalData,
  setShowPayModal, setShowGeneralForm, setSubmitting, setSuccessMsg, setUploading
}) {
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
      setShowPayModal(true);
    } catch (error) {
      notify(t("fund.member.messages.loadCampaignDetailError"));
    }
  };

  const handleUploadBill = async (e) => {
    const file = e.target.files[0];
    e.target.value = ""; // chọn lại đúng tệp vừa lỗi vẫn nhận
    if (!file) return;
    setUploading(true);
    try {
      const { mediaId } = await uploadImage(file, { usageType: "other" });
      setFormData(prev => ({ ...prev, evidence_media_id: mediaId }));
    } catch (error) {
      notify(friendlyErrorMessage(error, t));
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await apiRequest("/api/member/fund/report-payment", {
        method: "POST",
        body: JSON.stringify({
          ...formData,
          campaign_id: selectedCampaign.campaign.id
        })
      });
      setSuccessMsg(t("fund.member.messages.reportSuccess"));
      setTimeout(() => {
        setShowPayModal(false);
        setSuccessMsg("");
        loadData();
      }, 2500);
    } catch (error) {
      notify(friendlyErrorMessage(error, t));
    } finally {
      setSubmitting(false);
    }
  };

  const handleGeneralSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await apiRequest("/api/member/fund/income", {
        method: "POST",
        body: JSON.stringify({
          ...generalData,
          date: todayIsoDate()
        })
      });
      setSuccessMsg(t("fund.member.messages.generalSuccess"));
      setTimeout(() => {
        setShowGeneralForm(false);
        setSuccessMsg("");
        loadData();
      }, 2500);
    } catch (error) {
      notify(friendlyErrorMessage(error, t));
    } finally {
      setSubmitting(false);
    }
  };

  return { openPayModal, handleUploadBill, handleSubmit, handleGeneralSubmit };
}

export default function useMemberFund() {
  const { t } = useTranslation();
  const [selectedCampaign, setSelectedCampaign] = useState(null);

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
  const [showPayModal, setShowPayModal] = useState(false);
  const [showGeneralForm, setShowGeneralForm] = useState(false);
  const [selectedTransaction, setSelectedTransaction] = useState(null);

  const [formData, setFormData] = useState({ amount: "", note: "", method: "Chuyển khoản", evidence_media_id: null });
  const [generalData, setGeneralData] = useState({ amount: "", note: "", method: "Tiền mặt" });

  const [submitting, setSubmitting] = useState(false);
  const [successMsg, setSuccessMsg] = useState("");
  const [uploading, setUploading] = useState(false);

  const actions = createMemberFundActions({
    t, loadData, selectedCampaign, setSelectedCampaign, formData, setFormData, generalData,
    setShowPayModal, setShowGeneralForm, setSubmitting, setSuccessMsg, setUploading
  });

  return {
    t, campaigns, loading, loadError, loadData, mainLedgerTransactions,
    showPayModal, setShowPayModal, showGeneralForm, setShowGeneralForm,
    selectedCampaign, selectedTransaction, setSelectedTransaction,
    formData, setFormData, generalData, setGeneralData, submitting, uploading, successMsg, ...actions
  };
}
