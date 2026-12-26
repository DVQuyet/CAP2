import { useState } from "react";
import { useLanguage } from "../../../i18n/LanguageContext";
import usePendingApprovals, { usePendingFilters } from "../hooks/usePendingApprovals";
import { pendingTabs, pendingSummary } from "../model/pendingApprovals.js";
import { PendingHero, PendingSummary, PendingControls, PendingContentHead } from "../components/PendingOverview";
import { PendingUsers, PendingPosts, PendingMemories } from "../components/PendingLists";
import { PendingProfiles, PendingProfilePreview } from "../components/PendingProfiles";
import PrivateMemoryUsage from "../components/PrivateMemoryUsage.jsx";
import "./PendingApprovals.css";

export default function PendingApprovals() {
  const { t } = useLanguage();
  const [activeTab, setActiveTab] = useState("users");
  const {
    pending, loading, loadPending, actingId, message, error,
    approveUser, rejectUser, approvePost, rejectPost,
    approveProfile, rejectProfile, approveMemory, rejectMemory,
  } = usePendingApprovals(t);

  const [search, setSearch] = useState("");
  const [previewProfile, setPreviewProfile] = useState(null);

  const tabs = pendingTabs(pending, t);
  const currentTab = tabs.find((tab) => tab.key === activeTab) || tabs[0];
  const { filteredUsers, filteredPosts, filteredProfiles, filteredMemories, activeCount } =
    usePendingFilters(pending, search, activeTab);
  const summaryCards = pendingSummary(pending, t);

  return (
    <div className="pending-page pending-pro-page">
      <PendingHero t={t} loadPending={loadPending} loading={loading} />

      {message && <div className="manager-inline-message pending-pro-alert">{message}</div>}
      {error && <div className="manager-inline-error pending-pro-alert">{error}</div>}

      <PendingSummary summaryCards={summaryCards} loading={loading} />

      <PendingControls
        tabs={tabs} activeTab={activeTab} setActiveTab={setActiveTab}
        search={search} setSearch={setSearch} currentTab={currentTab} t={t}
      />

      <section className="pending-pro-content-card">
        <PendingContentHead currentTab={currentTab} activeCount={activeCount} t={t} />

        <div className="pending-pro-list">
          {loading && (
            <div className="pending-pro-empty">
              <span className="material-symbols-outlined">progress_activity</span>
              {t("manager.pending.loadingData")}
            </div>
          )}

          {!loading && activeTab === "users" && (
            <PendingUsers
              filteredUsers={filteredUsers} actingId={actingId} t={t}
              approveUser={approveUser} rejectUser={rejectUser}
            />
          )}

          {!loading && activeTab === "posts" && (
            <PendingPosts
              filteredPosts={filteredPosts} actingId={actingId} t={t}
              approvePost={approvePost} rejectPost={rejectPost}
            />
          )}

          {!loading && activeTab === "profiles" && (
            <PendingProfiles
              filteredProfiles={filteredProfiles} actingId={actingId} t={t}
              approveProfile={approveProfile} rejectProfile={rejectProfile}
              setPreviewProfile={setPreviewProfile}
            />
          )}

          {!loading && activeTab === "memories" && (
            <PendingMemories
              filteredMemories={filteredMemories} actingId={actingId} t={t}
              approveMemory={approveMemory} rejectMemory={rejectMemory}
            />
          )}
        </div>
      </section>

      {activeTab === "memories" && <PrivateMemoryUsage t={t} />}

      {previewProfile && (
        <PendingProfilePreview previewProfile={previewProfile} setPreviewProfile={setPreviewProfile} t={t} />
      )}
    </div>
  );
}
