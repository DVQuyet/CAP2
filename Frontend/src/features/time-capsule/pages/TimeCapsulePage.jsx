import { useTranslation } from "react-i18next";
import { useConfirm } from "../../../shared/components/confirmContext.js";
import AdminClanNotice from "../../../shared/components/AdminClanNotice";
import { isAdminWithoutClan } from "../../../shared/utils/adminClan.js";
import EditMemoryDialog from "../components/EditMemoryDialog";
import useClanContentActor from "../../../shared/hooks/useClanContentActor.js";
import MemoryForm from "../components/MemoryForm.jsx";
import MemoryList from "../components/MemoryList.jsx";
import useMemories from "../hooks/useMemories.js";
import useMemoryAlbum from "../hooks/useMemoryAlbum.js";
import useMemoryForm from "../hooks/useMemoryForm.js";
import "./TimeCapsulePage.css";

export default function TimeCapsulePage() {
  const { t } = useTranslation();
  const confirm = useConfirm();
  const contentActor = useClanContentActor();
  const isManager = [1, 2].includes(Number(contentActor?.roleId));
  const data = useMemories(t, confirm);
  const {
    memories, loading, loadError, loadMemories, readers, error, message, editingMemory, setEditingMemory,
    handleMemorySaved, handleDeleteMemory, nextBeforeId, loadMoreMemories, loadingMore,
  } = data;
  const form = useMemoryForm(t, data);
  const album = useMemoryAlbum(t, memories);
  const { stats } = album;

  if (isAdminWithoutClan(loadError)) return <AdminClanNotice />;

  return (
    <div className="time-capsule-page memory-page" data-no-translate="true">
      <section className="time-capsule-header memory-hero">
        <div>
          <span className="time-capsule-kicker">{t("timeCapsule.title")}</span>
          <h2>{t("timeCapsule.title")}</h2>
          <p>
            {t("timeCapsule.heroDescription")}
          </p>
        </div>
        <button type="button" className="time-capsule-refresh" onClick={loadMemories} disabled={loading}>
          <span className="material-symbols-outlined">refresh</span>
          {t("common.reload")}
        </button>
      </section>

      {(error || message) && <div className={`time-capsule-alert ${error ? "is-error" : "is-success"}`}>{error || message}</div>}

      <section className="memory-workbench">
        <MemoryForm t={t} isManager={isManager} readers={readers} {...form} />

        <aside className="memory-stats-panel">
          <div><strong>{stats.approved}</strong><span>{t("timeCapsule.stats.approved")}</span></div>
          <div><strong>{stats.pending}</strong><span>{t("timeCapsule.stats.pending")}</span></div>
          <div><strong>{stats.media}</strong><span>{t("timeCapsule.stats.media")}</span></div>
        </aside>
      </section>

      <MemoryList
        t={t} isManager={isManager} contentActor={contentActor} album={album}
        loading={loading} loadError={loadError} loadMemories={loadMemories} nextBeforeId={nextBeforeId}
        loadMoreMemories={loadMoreMemories} loadingMore={loadingMore}
        handleDeleteMemory={handleDeleteMemory} setEditingMemory={setEditingMemory}
      />

      {editingMemory && <EditMemoryDialog key={editingMemory.id} memory={editingMemory} onClose={() => setEditingMemory(null)} onSaved={handleMemorySaved} />}
    </div>
  );
}
