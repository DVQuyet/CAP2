import { useCallback, useEffect, useRef, useState } from "react";
import useAsyncData from "../../../shared/hooks/useAsyncData";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { getManagerTree } from "../api";
import ClanInfoModal from "../components/ClanInfoModal.jsx";
import { GeneratedKeysModal, TemporaryKeyPanel } from "../components/TreeEditKeyPanels.jsx";
import { useClanInfoForm } from "../hooks/useClanInfoForm.js";
import { useTreeEditKeys } from "../hooks/useTreeEditKeys.js";
import { useDismiss } from "../components/TreeToolbarParts/useDismiss";
import FamilyTreeEditor from "../components/FamilyTreeEditor.jsx";
import TreeGedcomActions from "../components/GedcomImport/TreeGedcomActions";
import { onSocketEvent } from "../../../services/socket";
import ErrorState from "../../../shared/components/ErrorState";
import LoadingState from "../../../shared/components/LoadingState";
import { friendlyErrorMessage } from "../../../shared/utils/friendlyError";
import { getCurrentUser } from "../../../shared/utils/auth";
import { duplicatesPath } from "../model/managerLinks.js";
import "../../manager/pages/manager.css";
import "./ManagerGenealogy.css";

const EMPTY_LAYOUT = { line_routes: {}, card_sizes: {} };
const EMPTY_TREE = { people: [], families: [], children: [], layoutSettings: EMPTY_LAYOUT, clan: null };
const asList = (value) => (Array.isArray(value) ? value : []);

// Gộp kết quả tải cây vào một object để mảng/đối tượng giữ nguyên danh tính giữa các lần render.
async function loadManagerTree() {
  const data = await getManagerTree();
  return {
    people: asList(data.treeMembers),
    families: asList(data.families),
    children: asList(data.children),
    layoutSettings: data.layoutSettings || EMPTY_LAYOUT,
    clan: data.clan || null,
  };
}

export default function GenealogySection() {
  const { t } = useTranslation();
  const { data: tree, loading, error: treeError, reload: loadTree, setData: setTree } = useAsyncData(loadManagerTree, { initialData: EMPTY_TREE });
  const { people, families, children, layoutSettings, clan } = tree;
  const error = treeError ? friendlyErrorMessage(treeError, t) : "";
  const [isFullscreen, setIsFullscreen] = useState(false);
  const treeKeys = useTreeEditKeys(clan?.id, people, t);
  const clanInfo = useClanInfoForm({ clan, setTree, loadTree, t });
  const keyPopoverRef = useRef(null);
  const { isKeyPanelOpen, setIsKeyPanelOpen, keyModalOpen } = treeKeys;
  const closeKeyPanel = useCallback(() => {
    setIsKeyPanelOpen(false);
    keyPopoverRef.current?.querySelector("button")?.focus();
  }, [setIsKeyPanelOpen]);
  // Hộp "khóa vừa tạo" đang mở phía trên thì bấm hay Esc ở hộp đó không đóng bảng bên dưới.
  useDismiss(keyPopoverRef, isKeyPanelOpen && !keyModalOpen, closeKeyPanel);
  const treeReloadTimerRef = useRef(null);

  const scheduleReloadTree = useCallback(() => {
    if (treeReloadTimerRef.current) {
      window.clearTimeout(treeReloadTimerRef.current);
    }

    treeReloadTimerRef.current = window.setTimeout(() => {
      treeReloadTimerRef.current = null;
      loadTree();
    }, 500);
  }, [loadTree]);

  useEffect(() => {
    const offTreeUpdated = onSocketEvent("tree_updated", (payload) => {
      const currentClanId = clan?.id || clan?.clan_id;
      if (
        payload?.clan_id &&
        currentClanId &&
        Number(payload.clan_id) !== Number(currentClanId)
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
  }, [scheduleReloadTree, clan?.id, clan?.clan_id]);

  useEffect(() => {
    return () => {
      if (treeReloadTimerRef.current) {
        window.clearTimeout(treeReloadTimerRef.current);
        treeReloadTimerRef.current = null;
      }
    };
  }, []);

  // Lần tải đầu chưa có cây: hiện khung chờ (kèm thông báo khi máy chủ khởi động lâu) thay vì vùng trắng.
  const renderEditor = () => (loading && !clan && people.length === 0 ? (
    <LoadingState variant="block" label={t("tree.messages.loading")} />
  ) : (
    <FamilyTreeEditor
      clan={clan}
      people={people}
      families={families}
      children={children}
      loading={loading && people.length === 0}
      reloading={loading}
      onReload={scheduleReloadTree}
      layoutSettings={layoutSettings}
    />
  ));

  return (
    <section className="manager-genealogy-page">
      <div className="manager-data-header">
        <div>
          <h2>{clan?.clan_name || t("tree.title")}</h2>
          <p>{t("tree.page.managerDescription")}</p>
        </div>
        <div className="tree-panel-actions">
          <button className="mgr-btnGhost tree-headAction" type="button" onClick={clanInfo.openClanInfo}>
            {t("tree.page.clanInfo")}
          </button>
          <div className="tree-action-popover" ref={keyPopoverRef}>
            <button
              className={`mgr-btnGhost tree-headAction ${isKeyPanelOpen ? "is-active" : ""}`}
              type="button"
              aria-expanded={isKeyPanelOpen}
              onClick={() => setIsKeyPanelOpen((value) => !value)}
            >
              {t("tree.page.temporaryEditKey")}
            </button>
            {isKeyPanelOpen ? <TemporaryKeyPanel treeKeys={treeKeys} onClose={closeKeyPanel} /> : null}
          </div>
          <button className="mgr-btnGhost tree-headAction" type="button" onClick={loadTree} disabled={loading}>
            {t("common.reload")}
          </button>
          <Link className="mgr-btnGhost tree-headAction" to="/manager/genealogy-book">
            {t("genealogyBook.entryLink")}
          </Link>
          <Link className="mgr-btnGhost tree-headAction" to={duplicatesPath(clan, getCurrentUser())}>
            {t("duplicates.entryLink")}
          </Link>
          <TreeGedcomActions clan={clan} people={people} loading={loading} onImported={loadTree} />
        </div>
      </div>

      {error && <ErrorState message={error} onRetry={loadTree} />}
      {clanInfo.isClanInfoOpen ? <ClanInfoModal clan={clan} info={clanInfo} people={people} families={families} children={children} /> : null}

      <div className="management-grid management-grid--single">
        <div className="panel-card tree-preview-panel">
          <div className="panel-header">
            <h2>{t("tree.page.editorTitle")}</h2>
            <span>{t("tree.page.memberCount", { count: people.length })}</span>
          </div>
          <div className="tree-container">{renderEditor()}</div>
        </div>
      </div>

      {keyModalOpen && <GeneratedKeysModal treeKeys={treeKeys} />}

      {isFullscreen && (
        <div className="tree-fullscreen-overlay" role="dialog" aria-modal="true">
          <div className="tree-fullscreen-panel">
            <div className="panel-header">
              <h2>{clan?.clan_name || t("tree.title")}</h2>
              <button className="mgr-btnGhost" type="button" data-modal-close onClick={() => setIsFullscreen(false)}>
                {t("tree.page.exitFullscreen")}
              </button>
            </div>
            <div className="tree-container tree-container--fullscreen">{renderEditor()}</div>
          </div>
        </div>
      )}
    </section>
  );
}
