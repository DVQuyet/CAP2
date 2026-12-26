import { useCallback, useMemo, useState } from "react";
import useDismissable from "../../../shared/hooks/useDismissable";
import { useTranslation } from "react-i18next";
import {
  getAdminAccounts,
  getAdminClans,
  createAdminAccount,
  updateAdminAccountAccess,
  deleteAdminAccount,
} from "../../../api/adminService";
import { friendlyErrorMessage } from "../../../shared/utils/friendlyError";
import { passwordPolicyMessage } from "../../../shared/utils/passwordPolicy";
import { useToast } from "../../../shared/components/ui/toastContext.js";
import useAsyncData from "../../../shared/hooks/useAsyncData";
import { accountName } from "../utils/accountSearch.js";
import {
  emptyForm, getClanCards, filterClanCards, paginateClanCards, filterAccounts, paginateAccounts,
} from "../model/memberAccounts.js";

const EMPTY_LISTS = { accounts: [], clans: [] };

function useMemberLists({
  accounts, clans, t, clanSearchTerm, searchTerm, filterRole, selectedClan,
  currentFolderPage, setCurrentFolderPage, currentAccountPage, setCurrentAccountPage,
}) {
  const clanCards = useMemo(() => getClanCards(accounts, clans, t), [accounts, clans, t]);

  const filteredClanCards = useMemo(() => (
    filterClanCards(clanCards, clanSearchTerm)
  ), [clanCards, clanSearchTerm]);

  const pagedClanCards = useMemo(() => (
    paginateClanCards(filteredClanCards, currentFolderPage)
  ), [filteredClanCards, currentFolderPage]);

  const filteredAccounts = useMemo(() => (
    filterAccounts(accounts, searchTerm, filterRole, selectedClan, t)
  ), [accounts, searchTerm, filterRole, selectedClan, t]);

  // Về trang 1 khi danh sách đã lọc đổi (trước đây gọi setState trong useMemo).
  const [prevFilteredClanCards, setPrevFilteredClanCards] = useState(filteredClanCards);
  if (prevFilteredClanCards !== filteredClanCards) {
    setPrevFilteredClanCards(filteredClanCards);
    setCurrentFolderPage(1);
  }
  const [prevFilteredAccounts, setPrevFilteredAccounts] = useState(filteredAccounts);
  if (prevFilteredAccounts !== filteredAccounts) {
    setPrevFilteredAccounts(filteredAccounts);
    setCurrentAccountPage(1);
  }

  const pagedAccounts = useMemo(() => (
    paginateAccounts(filteredAccounts, currentAccountPage)
  ), [filteredAccounts, currentAccountPage]);

  return { clanCards, filteredClanCards, pagedClanCards, filteredAccounts, pagedAccounts };
}

function getFormActions({
  form, setForm, initialForm, setInitialForm, saving, setSaving, setShowModal,
  selectedClan, t, toast, fetchData,
}) {
  const isFormDirty = JSON.stringify(form) !== initialForm;
  const closeFormModal = () => { if (!saving) setShowModal(false); }; // lưu xong sẽ đóng và xóa form: không để kịp mở tài khoản khác

  const openAdd = () => {
    const nextForm = {
      ...emptyForm,
      role_id: selectedClan === "admin" ? "1" : "3",
      clan_id: selectedClan && selectedClan !== "all" && selectedClan !== "none" && selectedClan !== "admin" ? selectedClan : "",
    };
    setInitialForm(JSON.stringify(nextForm));
    setForm(nextForm);
    setShowModal(true);
  };

  const openEdit = (account) => {
    const nextForm = {
      account_id: account.account_id,
      email: account.email || "",
      password: "",
      display_name: account.display_name || accountName(account, t),
      surname: account.surname || "",
      middle_name: account.middle_name || "",
      first_name: account.first_name || "",
      role_id: String(account.role_id || 3),
      status: account.status || "active",
      clan_id: account.clan_id ? String(account.clan_id) : "",
    };
    setInitialForm(JSON.stringify(nextForm));
    setForm(nextForm);
    setShowModal(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    const weakPassword = form.password ? passwordPolicyMessage(t, form.password, { email: form.email }) : null;
    if (weakPassword) { toast.error(weakPassword); return; }
    setSaving(true);
    try {
      const payload = { ...form, role_id: Number(form.role_id), clan_id: Number(form.role_id) === 1 ? null : (form.clan_id || null) };
      if (!payload.password) delete payload.password;
      if (form.account_id) {
        await updateAdminAccountAccess(form.account_id, payload);
      } else {
        await createAdminAccount(payload);
      }
      toast.success(form.account_id ? t("admin.accounts.messages.updated") : t("admin.accounts.messages.created"));
      setShowModal(false);
      setForm(emptyForm);
      fetchData();
    } catch (err) {
      toast.error(friendlyErrorMessage(err, t));
    } finally {
      setSaving(false);
    }
  };

  return { isFormDirty, closeFormModal, openAdd, openEdit, handleSave };
}

function getDeleteActions({ confirmDelete, setConfirmDelete, t, toast, fetchData }) {
  const handleDelete = (account) => {
    setConfirmDelete({ show: true, account });
  };

  const confirmDeleteAccount = async () => {
    if (!confirmDelete.account) return;
    const account = confirmDelete.account;
    setConfirmDelete({ show: false, account: null });
    try {
      await deleteAdminAccount(account.account_id);
      toast.success(t("admin.accounts.messages.deleted"));
      fetchData();
    } catch (err) {
      toast.error(friendlyErrorMessage(err, t));
    }
  };

  return { handleDelete, confirmDeleteAccount };
}

export default function useMembersPage() {
  const { t, i18n } = useTranslation();
  const { requestClose, backdropProps } = useDismissable();
  // Ảnh chụp form lúc mở modal để biết người dùng đã sửa chưa.
  const [initialForm, setInitialForm] = useState("");
  const [searchTerm, setSearchTerm] = useState("");
  const [clanSearchTerm, setClanSearchTerm] = useState("");
  const [filterRole, setFilterRole] = useState("all");
  const [selectedClan, setSelectedClan] = useState(null);
  const [showModal, setShowModal] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);

  const [currentFolderPage, setCurrentFolderPage] = useState(1);
  const [currentAccountPage, setCurrentAccountPage] = useState(1);

  const toast = useToast();
  const [confirmDelete, setConfirmDelete] = useState({ show: false, account: null });

  const loadAll = useCallback(async () => {
    const [aRes, cRes] = await Promise.all([getAdminAccounts(), getAdminClans()]);
    return { accounts: aRes.accounts || [], clans: cRes.clans || [] };
  }, []);
  const { data: lists, loading, error: loadError, reload: fetchData } = useAsyncData(loadAll, { initialData: EMPTY_LISTS });
  const { accounts, clans } = lists;
  const error = loadError ? friendlyErrorMessage(loadError, t) : "";

  const { clanCards, filteredClanCards, pagedClanCards, filteredAccounts, pagedAccounts } = useMemberLists({
    accounts, clans, t, clanSearchTerm, searchTerm, filterRole, selectedClan,
    currentFolderPage, setCurrentFolderPage, currentAccountPage, setCurrentAccountPage,
  });

  const openClanFolder = (clanId) => {
    setSelectedClan(String(clanId));
    setSearchTerm("");
    setFilterRole("all");
  };

  const backToClanFolders = () => {
    setSelectedClan(null);
    setSearchTerm("");
    setFilterRole("all");
  };

  const { isFormDirty, closeFormModal, openAdd, openEdit, handleSave } = getFormActions({
    form, setForm, initialForm, setInitialForm, saving, setSaving, setShowModal,
    selectedClan, t, toast, fetchData,
  });
  const { handleDelete, confirmDeleteAccount } = getDeleteActions({
    confirmDelete, setConfirmDelete, t, toast, fetchData,
  });

  return {
    t, loading, error, fetchData, selectedClan, clanCards, showModal, confirmDelete,
    folders: {
      clanSearchTerm, setClanSearchTerm, pagedClanCards, openClanFolder,
      currentFolderPage, filteredClanCards, setCurrentFolderPage, t,
    },
    filters: { backToClanFolders, searchTerm, setSearchTerm, openAdd, t },
    table: { currentAccountPage, filteredAccounts, setCurrentAccountPage, t },
    rows: { pagedAccounts, i18n, openEdit, handleDelete, t },
    modal: {
      backdropProps, closeFormModal, isFormDirty, handleSave, form, setForm,
      requestClose, selectedClan, clans, saving, t,
    },
    deletion: { confirmDelete, setConfirmDelete, confirmDeleteAccount, t },
  };
}
