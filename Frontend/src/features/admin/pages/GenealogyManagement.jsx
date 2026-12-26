import { useEffect, useMemo, useState, useCallback, useRef } from "react";
import { buttonLikeProps } from "../../../shared/utils/a11yClick";
import { useTranslation } from "react-i18next";
import {
    createAdminClan,
    deleteAdminClan,
    getAdminClans,
    getAdminClanTree,
    updateAdminClan,
} from "../../../api/adminService";
import FamilyTreeEditor from "../../tree/components/FamilyTreeEditor.jsx";
import { onSocketEvent } from "../../../services/socket";
import "./GenealogyManagement.css";
import { notify } from "../../../shared/utils/toast";
import { normalizeSearchText } from "../../../shared/utils/searchText";
import { passwordPolicyMessage } from "../../../shared/utils/passwordPolicy";
import { useConfirm } from "../../../shared/components/confirmContext.js";
import useDismissable from "../../../shared/hooks/useDismissable";
import { friendlyErrorMessage } from "../../../shared/utils/friendlyError";
import useAsyncData from "../../../shared/hooks/useAsyncData";
import LoadingState from "../../../shared/components/LoadingState";
import ErrorState from "../../../shared/components/ErrorState";

const emptyClanForm = {
    clan_name: "",
    history: "",
    hall_address: "",
    manager_email: "",
    manager_password: "",
    manager_surname: "",
    manager_middle_name: "",
    manager_first_name: "",
};

const EMPTY_TREE_VIEW = { clanId: null, clan: null, people: [], families: [], children: [], layoutSettings: { line_routes: {}, card_sizes: {} } };

export default function GenealogyManagement() {
    const { t } = useTranslation();
    const confirm = useConfirm();
    const { requestClose, backdropProps } = useDismissable();
    // Ảnh chụp form lúc mở modal để biết người dùng đã sửa chưa.
    const [initialForm, setInitialForm] = useState("");
    const loadClans = useCallback(() => getAdminClans().then((res) => res.clans || []), []);
    const { data: clans, loading, error: clansError, reload: reloadClans } = useAsyncData(loadClans, { initialData: [] });
    const [chosenClanId, setSelectedClanId] = useState(() => Number(new URLSearchParams(window.location.search).get("clan")) || null); // ?clan= từ trang thống kê
    // Clan đang chọn bị xoá (hoặc chưa chọn) thì lấy clan đầu tiên.
    const selectedClanId = loading || clans.some((clan) => clan.id === chosenClanId)
        ? chosenClanId
        : clans[0]?.id || null;
    const [searchTerm, setSearchTerm] = useState("");
    const [modalMode, setModalMode] = useState(null);
    const [clanForm, setClanForm] = useState(emptyClanForm);
    const isFormDirty = JSON.stringify(clanForm) !== initialForm;
    const [formError, setFormError] = useState("");
    const [saving, setSaving] = useState(false);
    const treeReloadTimerRef = useRef(null);

    const fetchClans = useCallback((preferredClanId = null) => {
        if (preferredClanId) setSelectedClanId(preferredClanId);
        reloadClans();
    }, [reloadClans]);

    useEffect(() => {
        if (clansError) notify(friendlyErrorMessage(clansError, t));
    }, [clansError, t]);

    const loadTree = useCallback(async () => {
        if (!selectedClanId) return EMPTY_TREE_VIEW;
        const res = await getAdminClanTree(selectedClanId);
        return {
            clanId: selectedClanId,
            clan: res.clan,
            people: res.treeMembers || [],
            families: res.families || [],
            children: res.children || [],
            layoutSettings: res.layoutSettings || EMPTY_TREE_VIEW.layoutSettings,
        };
    }, [selectedClanId]);
    const { data: treeData, loading: treeLoading, error: treeError, reload: fetchTree } = useAsyncData(loadTree, { initialData: EMPTY_TREE_VIEW });
    // Lỗi mà chưa có cây của clan đang chọn thì hiện ErrorState; tải lại nền lỗi thì giữ cây đang xem và báo.
    const hasTree = treeData.clanId === selectedClanId;

    useEffect(() => {
        if (treeError && hasTree) notify(friendlyErrorMessage(treeError, t));
    }, [treeError, hasTree, t]);

    const scheduleReloadTree = useCallback(() => {
        if (treeReloadTimerRef.current) {
            window.clearTimeout(treeReloadTimerRef.current);
        }

        treeReloadTimerRef.current = window.setTimeout(() => {
            treeReloadTimerRef.current = null;
            fetchTree();
        }, 500);
    }, [fetchTree]);

    useEffect(() => {
        const offTreeUpdated = onSocketEvent("tree_updated", (payload) => {
            if (
                payload?.clan_id &&
                selectedClanId &&
                Number(payload.clan_id) !== Number(selectedClanId)
            ) {
                return;
            }

            if (payload?.action === "tree_layout_updated") {
                return;
            }

            scheduleReloadTree();
        });

        return () => {
            offTreeUpdated();
        };
    }, [scheduleReloadTree, selectedClanId]);

    useEffect(() => {
        return () => {
            if (treeReloadTimerRef.current) {
                window.clearTimeout(treeReloadTimerRef.current);
                treeReloadTimerRef.current = null;
            }
        };
    }, []);

    const filteredClans = useMemo(() => {
        const keyword = normalizeSearchText(searchTerm);
        if (!keyword) return clans;
        return clans.filter(clan =>
            normalizeSearchText(clan.clan_name).includes(keyword) || normalizeSearchText(clan.owner_name).includes(keyword)
        );
    }, [clans, searchTerm]);

    const selectedClan = useMemo(
        () => clans.find(clan => clan.id === selectedClanId) || null,
        [clans, selectedClanId]
    );

    const openCreateModal = () => {
        setModalMode("create");
        setInitialForm(JSON.stringify(emptyClanForm));
        setClanForm(emptyClanForm);
        setFormError("");
    };

    const openEditModal = (clan) => {
        const nextForm = {
            ...emptyClanForm,
            clan_name: clan?.clan_name || "",
            history: clan?.history || "",
            hall_address: clan?.hall_address || "",
        };
        setModalMode("edit");
        setInitialForm(JSON.stringify(nextForm));
        setClanForm(nextForm);
        setFormError("");
    };

    const closeModal = () => {
        if (saving) return;
        setModalMode(null);
        setFormError("");
    };

    const handleSubmitClan = async (event) => {
        event.preventDefault();
        const clanName = clanForm.clan_name.trim();
        if (!clanName) {
            setFormError(t("admin.genealogy.messages.clanNameRequired"));
            return;
        }
        if (modalMode === "create") {
            if (!clanForm.manager_email.trim() || !clanForm.manager_password.trim()) {
                setFormError(t("admin.genealogy.messages.managerAccountRequired"));
                return;
            }
            const weakPassword = passwordPolicyMessage(t, clanForm.manager_password, { email: clanForm.manager_email });
            if (weakPassword) { setFormError(weakPassword); return; }
            if (!clanForm.manager_surname.trim() && !clanForm.manager_first_name.trim()) {
                setFormError(t("admin.genealogy.messages.managerNameRequired"));
                return;
            }
        }
        setSaving(true);
        setFormError("");
        try {
            if (modalMode === "edit" && selectedClanId) {
                await updateAdminClan(selectedClanId, { ...clanForm, clan_name: clanName });
                await fetchClans(selectedClanId);
            } else {
                const res = await createAdminClan({ ...clanForm, clan_name: clanName });
                await fetchClans(res.clan?.id || null);
            }
            setModalMode(null);
        } catch (err) {
            setFormError(friendlyErrorMessage(err, t));
        } finally {
            setSaving(false);
        }
    };

    const handleDeleteClan = async (clan) => {
        if (!clan?.id) return;
        const ok = await confirm({ message: t("admin.genealogy.messages.deleteConfirm", { name: clan.clan_name }), tone: "danger" });
        if (!ok) return;
        try {
            await deleteAdminClan(clan.id);
            await fetchClans();
        } catch (err) {
            notify(friendlyErrorMessage(err, t));
        }
    };

    if (loading && clans.length === 0) return <LoadingState variant="cards" label={t("admin.genealogy.messages.loading")} />;

    return (
        <div className="genealogy-management premium-page">
            <aside className="clan-sidebar">
                <div className="sidebar-header">
                    <h3>{t("admin.genealogy.sidebar.title")}</h3>
                    <button className="add-clan-btn" onClick={openCreateModal} type="button">
                        <span className="material-symbols-outlined">add</span>
                        {t("admin.genealogy.sidebar.addBtn")}
                    </button>
                </div>

                <div className="clan-search-box">
                    <span className="material-symbols-outlined">search</span>
                    <input
                        value={searchTerm}
                        onChange={(event) => setSearchTerm(event.target.value)}
                        placeholder={t("admin.genealogy.sidebar.searchPlaceholder")}
                    />
                    {searchTerm && (
                        <button type="button" onClick={() => setSearchTerm("")} aria-label={t("admin.genealogy.sidebar.clearSearch")}>
                            <span className="material-symbols-outlined">close</span>
                        </button>
                    )}
                </div>

                <div className="clan-list">
                    {filteredClans.length === 0 ? (
                        <div className="empty-clan-list">{t("admin.genealogy.sidebar.empty")}</div>
                    ) : filteredClans.map(clan => (
                        <div {...buttonLikeProps}
                            key={clan.id}
                            className={`clan-item ${selectedClanId === clan.id ? 'active' : ''}`}
                            onClick={() => setSelectedClanId(clan.id)}
                        >
                            <span className="material-symbols-outlined">account_balance</span>
                            <div className="clan-info">
                                <strong>{clan.clan_name}</strong>
                                <span>{t("admin.genealogy.sidebar.stats", { count: clan.member_count, managerCount: clan.manager_count || 0 })}</span>
                                {clan.owner_name ? <small>{t("admin.genealogy.sidebar.owner", { name: clan.owner_name })}</small> : null}
                            </div>
                            <div className="clan-actions" onClick={(event) => event.stopPropagation()}>
                                <button type="button" title={t("admin.genealogy.modal.editTitle")} aria-label={t("admin.genealogy.modal.editTitle")} onClick={() => { setSelectedClanId(clan.id); openEditModal(clan); }}>
                                    <span className="material-symbols-outlined">edit</span>
                                </button>
                                <button type="button" className="danger" title={t("admin.genealogy.messages.deleteTitle")} aria-label={t("admin.genealogy.messages.deleteTitle")} onClick={() => handleDeleteClan(clan)}>
                                    <span className="material-symbols-outlined">delete</span>
                                </button>
                            </div>
                        </div>
                    ))}
                </div>
            </aside>

            <main className="tree-view-main">
                <div className="tree-canvas-container">
                    {selectedClan && treeError && !hasTree ? (
                        <ErrorState error={treeError} onRetry={fetchTree} />
                    ) : selectedClan ? (
                        <FamilyTreeEditor
                            clan={treeData.clan}
                            people={treeData.people}
                            families={treeData.families}
                            children={treeData.children}
                            layoutSettings={treeData.layoutSettings}
                            loading={treeLoading && !hasTree}
                            reloading={treeLoading}
                            onReload={scheduleReloadTree}
                        />
                    ) : (
                        <div className="empty-tree-state">{t("admin.genealogy.main.empty")}</div>
                    )}
                </div>
            </main>

            {modalMode && (
                <div className="clan-modal-backdrop" {...backdropProps(closeModal, isFormDirty)}>
                    <form className="clan-modal" onSubmit={handleSubmitClan} onClick={(event) => event.stopPropagation()}>
                        <button aria-label={t("common.close")} type="button" className="close-modal" onClick={() => requestClose(closeModal, isFormDirty)}>
                            <span className="material-symbols-outlined">close</span>
                        </button>
                        <h3>{modalMode === "edit" ? t("admin.genealogy.modal.editTitle") : t("admin.genealogy.modal.createTitle")}</h3>
                        <label>
                            <span>{t("admin.genealogy.modal.fields.clanName")} <b>*</b></span>
                            <input
                                value={clanForm.clan_name} maxLength={200}
                                onChange={(event) => setClanForm(prev => ({ ...prev, clan_name: event.target.value }))}
                                placeholder={t("admin.genealogy.modal.fields.clanNamePlaceholder")}
                                autoFocus
                            />
                        </label>
                        <label>
                            {t("admin.genealogy.modal.fields.history")}
                            <textarea
                                value={clanForm.history}
                                onChange={(event) => setClanForm(prev => ({ ...prev, history: event.target.value }))}
                                placeholder={t("admin.genealogy.modal.fields.historyPlaceholder")}
                                rows={4}
                            />
                        </label>
                        <label>
                            {t("admin.genealogy.modal.fields.hallAddress")}
                            <input
                                value={clanForm.hall_address}
                                onChange={(event) => setClanForm(prev => ({ ...prev, hall_address: event.target.value }))}
                                placeholder={t("admin.genealogy.modal.fields.hallAddressPlaceholder")}
                            />
                        </label>
                        {modalMode === "create" && (
                            <div className="manager-account-section">
                                <div className="manager-section-title">
                                    <span className="material-symbols-outlined">manage_accounts</span>
                                    <div>
                                        <strong>{t("admin.genealogy.modal.fields.managerSection.title")}</strong>
                                        <p>{t("admin.genealogy.modal.fields.managerSection.subtitle")}</p>
                                    </div>
                                </div>
                                <label>
                                    <span>{t("admin.genealogy.modal.fields.managerSection.email")} <b>*</b></span>
                                    <input
                                        type="email"
                                        value={clanForm.manager_email}
                                        onChange={(event) => setClanForm(prev => ({ ...prev, manager_email: event.target.value }))}
                                        placeholder="manager@example.com"
                                    />
                                </label>
                                <label>
                                    <span>{t("admin.genealogy.modal.fields.managerSection.password")} <b>*</b></span>
                                    <input
                                        type="password"
                                        value={clanForm.manager_password}
                                        onChange={(event) => setClanForm(prev => ({ ...prev, manager_password: event.target.value }))}
                                        placeholder={t("admin.genealogy.modal.fields.managerSection.passwordHint")}
                                        autoComplete="new-password"
                                    />
                                </label>
                                <div className="manager-name-grid">
                                    <label>
                                        <span>{t("admin.genealogy.modal.fields.managerSection.surname")} <b>*</b></span>
                                        <input
                                            value={clanForm.manager_surname}
                                            onChange={(event) => setClanForm(prev => ({ ...prev, manager_surname: event.target.value }))}
                                            placeholder={t("admin.genealogy.modal.fields.managerSection.surnamePlaceholder")}
                                        />
                                    </label>
                                    <label>
                                        {t("admin.genealogy.modal.fields.managerSection.middleName")}
                                        <input
                                            value={clanForm.manager_middle_name}
                                            onChange={(event) => setClanForm(prev => ({ ...prev, manager_middle_name: event.target.value }))}
                                            placeholder={t("admin.genealogy.modal.fields.managerSection.middleNamePlaceholder")}
                                        />
                                    </label>
                                    <label>
                                        <span>{t("admin.genealogy.modal.fields.managerSection.firstName")} <b>*</b></span>
                                        <input
                                            value={clanForm.manager_first_name}
                                            onChange={(event) => setClanForm(prev => ({ ...prev, manager_first_name: event.target.value }))}
                                            placeholder={t("admin.genealogy.modal.fields.managerSection.firstNamePlaceholder")}
                                        />
                                    </label>
                                </div>
                            </div>
                        )}
                        {formError && <p className="clan-form-error">{formError}</p>}
                        <div className="clan-modal-actions">
                            <button type="button" className="secondary" onClick={() => requestClose(closeModal, isFormDirty)} disabled={saving}>{t("admin.genealogy.modal.actions.cancel")}</button>
                            <button type="submit" disabled={saving}>
                                {saving ? t("admin.genealogy.modal.actions.saving") : t("admin.genealogy.modal.actions.save")}
                            </button>
                        </div>
                    </form>
                </div>
            )}
        </div>
    );
}
