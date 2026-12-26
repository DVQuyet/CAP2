import { useState, useCallback } from "react";
import { useTranslation } from "react-i18next";
import { uploadImage } from "../../../api/mediaUpload";
import { apiRequest, buildApiUrl } from "../../../services/api";
import useAsyncData from "../../../shared/hooks/useAsyncData";
import { notify } from "../../../shared/utils/toast";
import { friendlyErrorMessage } from "../../../shared/utils/friendlyError";
import {
  buildApprovePayload, buildCampaignPayload, buildCampaignUpdates, buildExpensePayload, campaignYears,
  filterCampaigns, findManagerPersonId, getCurrentUserFromStorage,
  initialApprovalData, initialCampaignForm, initialGeneralTx, normalizeMembers as normalizeMembersRaw,
  summarizeFund, translateCategory as translateCategoryRaw, translateMethod as translateMethodRaw
} from "../model/fundLogic.js";

const EMPTY_FUND = { campaigns: [], transactions: [], members: [] };

function useFundData(normalizeMembers) {
  // Tải chiến dịch, giao dịch và thành viên (thử lần lượt các API thành viên) qua useAsyncData.
  const loadFund = useCallback(async () => {
    const campData = await apiRequest("/api/manager/fund/campaigns");
    const txData = await apiRequest("/api/manager/fund/transactions");
    let members = [];
    for (const url of ["/api/manager/members", "/api/manager/people", "/api/members", "/api/people"]) {
      try {
        members = normalizeMembers(await apiRequest(url));
        if (members.length > 0) break;
      } catch {
        // API này không dùng được, thử API kế tiếp.
      }
    }
    return { campaigns: campData.campaigns || [], transactions: txData.transactions || [], members };
  }, [normalizeMembers]);
  const { data: fund, loading, error: loadError, reload: loadData } = useAsyncData(loadFund, { initialData: EMPTY_FUND });
  const { campaigns, transactions, members } = fund;
  return { campaigns, transactions, members, loading, loadError, loadData };
}

function createExcelHandlers(t, loadData, setImporting) {
  const handleExportExcel = async (campaignId = null) => {
    try {
      const token = localStorage.getItem("auth_token");
      const url = campaignId
        ? buildApiUrl(`/api/manager/fund/export?campaign_id=${campaignId}`)
        : buildApiUrl(`/api/manager/fund/export?year=${new Date().getFullYear()}`);

      const response = await fetch(url, {
        headers: {
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw Object.assign(new Error(errorData.message || t("fund.messages.exportError")), { status: response.status });
      }

      const blob = await response.blob();
      const downloadUrl = window.URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = downloadUrl;
      const filename = campaignId
        ? t("fund.export.campaignFilename", { campaignId })
        : t("fund.export.yearlyFilename", { year: new Date().getFullYear() });
      link.setAttribute("download", filename);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(downloadUrl);
    } catch (error) {
      notify(friendlyErrorMessage(error, t));
    }
  };

  const handleImportExcel = async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    setImporting(true);

    const formData = new FormData();
    formData.append("file", file);

    try {
      await apiRequest("/api/manager/fund/import", {
        method: "POST",
        body: formData,
        headers: {}
      });

      notify(t("fund.messages.importSuccess"));
      loadData();
    } catch (error) {
      notify(friendlyErrorMessage(error, t));
    } finally {
      setImporting(false);
    }
  };

  return { handleExportExcel, handleImportExcel };
}

function createCampaignHandlers({
  t, loadData, setSubmitting, setUploading, formData, setFormData, setShowCampaignModal,
  selectedCampaign, setSelectedCampaign, setShowLedgerModal
}) {
  const handleQRUpload = async (e) => {
    const file = e.target.files[0];
    e.target.value = ""; // chọn lại đúng tệp vừa lỗi vẫn nhận
    if (!file) return;

    setUploading(true);
    try {
      const { mediaId } = await uploadImage(file, { usageType: "other" });
      setFormData((prev) => ({ ...prev, qr_code_media_id: mediaId }));
    } catch (error) {
      notify(friendlyErrorMessage(error, t));
    } finally {
      setUploading(false);
    }
  };

  const handleCreateCampaign = async (e) => {
    e.preventDefault();
    setSubmitting(true);

    try {
      await apiRequest("/api/manager/fund/campaigns", {
        method: "POST",
        body: JSON.stringify(buildCampaignPayload(formData))
      });

      setShowCampaignModal(false);
      loadData();
    } catch (error) {
      notify(friendlyErrorMessage(error, t));
    } finally {
      setSubmitting(false);
    }
  };

  const handleUpdateCampaign = async (campaignId, updates) => {
    try {
      const cleanUpdates = buildCampaignUpdates(updates);

      await apiRequest(`/api/manager/fund/campaigns/${campaignId}`, {
        method: "PATCH",
        body: JSON.stringify(cleanUpdates)
      });

      if (selectedCampaign) {
        const data = await apiRequest(`/api/manager/fund/campaigns/${campaignId}`);
        setSelectedCampaign(data);
      }

      loadData();
    } catch (error) {
      notify(t("fund.messages.updateCampaignError"));
    }
  };

  const openCampaignLedger = async (campaign) => {
    try {
      const data = await apiRequest(`/api/manager/fund/campaigns/${campaign.id}`);
      setSelectedCampaign(data);
      setShowLedgerModal(true);
    } catch (error) {
      notify(t("fund.messages.loadCampaignDetailError"));
    }
  };

  return { handleQRUpload, handleCreateCampaign, handleUpdateCampaign, openCampaignLedger };
}

function createTransactionHandlers({
  t, loadData, setSubmitting, approvalData, setShowApprovalModal,
  selectedCampaign, setSelectedCampaign, generalTx, setGeneralTx, setShowGeneralForm
}) {
  const handleApprove = async (e) => {
    e.preventDefault();
    setSubmitting(true);

    try {
      await apiRequest("/api/manager/fund/approve", {
        method: "POST",
        body: JSON.stringify(buildApprovePayload(approvalData))
      });

      setShowApprovalModal(false);

      if (selectedCampaign) {
        const data = await apiRequest(`/api/manager/fund/campaigns/${selectedCampaign.campaign.id}`);
        setSelectedCampaign(data);
      }

      loadData();
    } catch (error) {
      notify(friendlyErrorMessage(error, t));
    } finally {
      setSubmitting(false);
    }
  };

  const handleGeneralTx = async (e) => {
    e.preventDefault();
    setSubmitting(true);

    try {
      await apiRequest("/api/manager/fund/expense", {
        method: "POST",
        body: JSON.stringify(buildExpensePayload(generalTx))
      });

      setShowGeneralForm(false);
      setGeneralTx(initialGeneralTx());
      loadData();
    } catch (error) {
      notify(friendlyErrorMessage(error, t));
    } finally {
      setSubmitting(false);
    }
  };

  return { handleApprove, handleGeneralTx };
}

export default function useClanFund() {
  const { t } = useTranslation();
  const [selectedCampaign, setSelectedCampaign] = useState(null);
  const [showCampaignModal, setShowCampaignModal] = useState(false);
  const [showLedgerModal, setShowLedgerModal] = useState(false);
  const [showGeneralForm, setShowGeneralForm] = useState(false);
  const [showApprovalModal, setShowApprovalModal] = useState(false);
  const [importing, setImporting] = useState(false);
  const [selectedTransaction, setSelectedTransaction] = useState(null);
  const [showPendingModal, setShowPendingModal] = useState(false);
  const [filterYear, setFilterYear] = useState(new Date().getFullYear());
  const [filterMonth, setFilterMonth] = useState("");

  const [formData, setFormData] = useState(initialCampaignForm);

  const currentUser = getCurrentUserFromStorage();

  const normalizeMembers = useCallback((rawData) => normalizeMembersRaw(rawData, t), [t]);

  const getManagerPersonId = () => findManagerPersonId(currentUser, members);

  const translateCategory = (cat) => translateCategoryRaw(cat, t);

  const translateMethod = (m) => translateMethodRaw(m, t);

  const [generalTx, setGeneralTx] = useState(initialGeneralTx);

  const [approvalData, setApprovalData] = useState(initialApprovalData);

  const [submitting, setSubmitting] = useState(false);
  const [uploading, setUploading] = useState(false);

  const { campaigns, transactions, members, loading, loadError, loadData } = useFundData(normalizeMembers);
  const { handleExportExcel, handleImportExcel } = createExcelHandlers(t, loadData, setImporting);
  const { handleQRUpload, handleCreateCampaign, handleUpdateCampaign, openCampaignLedger } = createCampaignHandlers({
    t, loadData, setSubmitting, setUploading, formData, setFormData, setShowCampaignModal,
    selectedCampaign, setSelectedCampaign, setShowLedgerModal
  });
  const { handleApprove, handleGeneralTx } = createTransactionHandlers({
    t, loadData, setSubmitting, approvalData, setShowApprovalModal,
    selectedCampaign, setSelectedCampaign, generalTx, setGeneralTx, setShowGeneralForm
  });

  const {
    totalIncome, totalExpense, currentBalance, pendingTransactions, mainLedgerTransactions, activeCampaignCount
  } = summarizeFund(transactions, campaigns);

  const filteredCampaigns = filterCampaigns(campaigns, filterYear, filterMonth);

  const years = campaignYears(campaigns);

  return {
    showCampaignModal, showLedgerModal, selectedCampaign, showApprovalModal,
    showGeneralForm, selectedTransaction, showPendingModal,
    headerProps: {
      t, importing, handleImportExcel, setShowPendingModal, pendingTransactions,
      handleExportExcel, setShowGeneralForm, setShowCampaignModal
    },
    statsProps: { t, currentBalance, totalIncome, totalExpense, activeCampaignCount },
    campaignsProps: {
      t, filterYear, setFilterYear, filterMonth, setFilterMonth, years,
      loading, loadError, loadData, filteredCampaigns, openCampaignLedger
    },
    ledgerProps: { t, mainLedgerTransactions, setSelectedTransaction, translateMethod },
    createProps: { t, formData, setFormData, handleQRUpload, setShowCampaignModal, handleCreateCampaign, submitting, uploading },
    campaignLedgerProps: {
      t, selectedCampaign, handleUpdateCampaign, handleExportExcel,
      setShowLedgerModal, setApprovalData, setShowApprovalModal
    },
    approvalProps: { t, setShowApprovalModal, approvalData, setApprovalData, handleApprove, submitting },
    expenseProps: {
      t, generalTx, setGeneralTx, campaigns, members, getManagerPersonId,
      setShowGeneralForm, handleGeneralTx, submitting
    },
    detailProps: {
      t, selectedTransaction, setSelectedTransaction, translateMethod,
      translateCategory, setApprovalData, setShowApprovalModal
    },
    pendingProps: {
      t, pendingTransactions, setShowPendingModal, setSelectedTransaction, setApprovalData, setShowApprovalModal
    }
  };
}
