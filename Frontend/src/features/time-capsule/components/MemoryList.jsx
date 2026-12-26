import LoadingState from "../../../shared/components/LoadingState";
import EmptyState from "../../../shared/components/EmptyState";
import ErrorState from "../../../shared/components/ErrorState";
import MemoryCard from "./MemoryCard.jsx";

function MemoryFilters({ t, albumTabs, albumCategory, setAlbumCategory, albumCounts, filter, setFilter }) {
  return (
    <div className="time-capsule-list-head">
      <div>
        <h3>{t("timeCapsule.list.title")}</h3>
        <span>{t("timeCapsule.list.description")}</span>
      </div>
      <div className="memory-filter-panel">
        <div className="memory-album-tabs" aria-label={t("timeCapsule.album.ariaLabel")}>
          {albumTabs.map((tab) => (
            <button
              key={tab.value}
              type="button"
              className={albumCategory === tab.value ? "active" : ""}
              onClick={() => setAlbumCategory(tab.value)}
            >
              <span className="material-symbols-outlined">{tab.icon}</span>
              <strong>{tab.label}</strong>
              <small>{albumCounts[tab.value] || 0}</small>
            </button>
          ))}
        </div>
        <div className="memory-filter-group">
          <button className={filter === "all" ? "active" : ""} onClick={() => setFilter("all")}>{t("common.all")}</button>
          <button className={filter === "approved" ? "active" : ""} onClick={() => setFilter("approved")}>{t("common.approved")}</button>
          <button className={filter === "pending" ? "active" : ""} onClick={() => setFilter("pending")}>{t("common.pending")}</button>
        </div>
      </div>
    </div>
  );
}

export default function MemoryList({
  t, isManager, contentActor, album, loading, loadError, loadMemories, nextBeforeId,
  loadMoreMemories, loadingMore, handleDeleteMemory, setEditingMemory,
}) {
  const {
    albumTabs, albumCategory, visibleMemories, showCarousel, currentCarouselMemory,
    goToPreviousMemory, goToNextMemory, carouselIndex,
  } = album;
  return (
    <section className="time-capsule-list memory-list-section">
      <MemoryFilters t={t} {...album} />

      {loading ? (
        <LoadingState variant="cards" label={t("timeCapsule.list.loading")} />
      ) : loadError ? (
        <ErrorState error={loadError} onRetry={loadMemories} />
      ) : visibleMemories.length === 0 ? (
        <EmptyState icon="photo_library" title={t("timeCapsule.album.empty", { category: albumTabs.find((tab) => tab.value === albumCategory)?.label || t("timeCapsule.album.thisCategory") })} />
      ) : showCarousel && currentCarouselMemory ? (
        <div className="memory-carousel-stage">
          <MemoryCard
            key={currentCarouselMemory.id}
            memory={currentCarouselMemory}
            t={t}
            showCarouselControls={visibleMemories.length > 1}
            onPrevious={goToPreviousMemory}
            onNext={goToNextMemory}
            onDelete={handleDeleteMemory}
            onEdit={setEditingMemory}
            contentActor={contentActor}
            isManagerView={isManager}
          />
          <div className="memory-carousel-counter">
            {carouselIndex + 1} / {visibleMemories.length}
          </div>
        </div>
      ) : (
        <div className="memory-feed">
          {visibleMemories.map((memory) => (
            <MemoryCard
              key={memory.id}
              memory={memory}
              t={t}
              onDelete={handleDeleteMemory}
              onEdit={setEditingMemory}
              contentActor={contentActor}
              isManagerView={isManager}
            />
          ))}
        </div>
      )}

      {nextBeforeId && !loading && (
        <button
          type="button"
          className="time-capsule-refresh memory-load-more"
          onClick={loadMoreMemories}
          disabled={loadingMore}
          style={{ margin: "16px auto", display: "flex" }}
        >
          {loadingMore ? t("common.loading") : t("timeCapsule.loadMore")}
        </button>
      )}
    </section>
  );
}
