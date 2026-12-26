import { mediaUrlFromId, withMediaAccess } from "../../../shared/utils/media";
import { formatDateTimeVN } from "../../../shared/utils/dateFormat";
import { canModifyMemory } from "../model/memoryPermissions.js";
import { getMediaKind, getStatusLabel, getVisibilityLabel } from "../model/memoryAlbum.js";

function MemoryMedia({ memory, t, showCarouselControls = false, onPrevious, onNext }) {
  // Ưu tiên media_id để tạo URL đúng từ backend, fallback về media_url nếu không có id
  const url = mediaUrlFromId(memory.media_id) || withMediaAccess(memory.media_url) || "";
  if (!url) return null;
  const kind = getMediaKind(memory);
  const mediaAlt = memory.title || t("timeCapsule.defaultMemoryTitle");

  if (kind === "image" || kind === "video") {
    return (
      <div className="memory-media-frame">
        {kind === "image" ? (
          <img className="memory-media" src={url} alt={mediaAlt} loading="lazy" decoding="async" />
        ) : (
          <video className="memory-media" src={url} controls preload="metadata" />
        )}
        {showCarouselControls ? (
          <>
            <button type="button" className="memory-carousel-arrow is-left" onClick={onPrevious} aria-label={t("timeCapsule.carousel.previous")}>
              <span className="material-symbols-outlined">chevron_left</span>
            </button>
            <button type="button" className="memory-carousel-arrow is-right" onClick={onNext} aria-label={t("timeCapsule.carousel.next")}>
              <span className="material-symbols-outlined">chevron_right</span>
            </button>
          </>
        ) : null}
      </div>
    );
  }

  if (kind === "audio") return <audio className="memory-audio" src={url} controls />;
  return (
    <a className="memory-file-link" href={url} target="_blank" rel="noreferrer">
      <span className="material-symbols-outlined">attach_file</span>
      {memory.original_filename || t("timeCapsule.openAttachment")}
    </a>
  );
}

export default function MemoryCard({ memory, isManagerView = false, t, showCarouselControls = false, onPrevious, onNext, onDelete, onEdit, contentActor }) {
  const canModify = onDelete && canModifyMemory(contentActor, memory);
  return (
    <article className={`memory-card is-${memory.status || "approved"}`}>
      <div className="memory-card-head">
        <div className="memory-author-avatar">
          {(memory.author_name || "K").slice(0, 1).toUpperCase()}
        </div>
        <div>
          <h3>{memory.title || t("timeCapsule.defaultMemoryTitle")}</h3>
          <p>
            {memory.author_name || t("timeCapsule.defaultAuthor")} • {memory.created_at ? formatDateTimeVN(memory.created_at) : t("timeCapsule.notUpdated")}
          </p>
        </div>
        <div className="memory-card-head-right">
          <span className={`memory-status is-${memory.status || "approved"}`}>{getStatusLabel(memory.status, t)}</span>
          {canModify && (
            <div className="memory-card-actions">
              {onEdit && <button type="button" className="memory-action-btn" onClick={() => onEdit(memory)} title={t("timeCapsule.card.edit")} aria-label={t("timeCapsule.card.edit")}><span className="material-symbols-outlined">edit</span></button>}
              <button type="button" className="memory-action-btn is-danger" onClick={() => onDelete(memory.id)} title={t("timeCapsule.card.delete")} aria-label={t("timeCapsule.card.delete")}><span className="material-symbols-outlined">delete</span></button>
            </div>
          )}
        </div>
      </div>
      {memory.content && <p className="memory-content">{memory.content}</p>}
      <MemoryMedia memory={memory} t={t} showCarouselControls={showCarouselControls} onPrevious={onPrevious} onNext={onNext} />
      <div className="memory-access-meta">
        <span className="material-symbols-outlined">visibility</span>
        <span>{getVisibilityLabel(memory.visibility, t)}</span>
        {memory.visibility === "selected" && Number(memory.reader_count || 0) > 0 ? <span>{t("timeCapsule.readerCount", { count: memory.reader_count })}</span> : null}
        {memory.scheduled_publish_at ? <span>{t("timeCapsule.scheduledPost", { date: formatDateTimeVN(memory.scheduled_publish_at) })}</span> : null}
      </div>
      {memory.status === "pending" && !isManagerView && (
        <div className="memory-note">{t("timeCapsule.pendingNotice")}</div>
      )}
      {memory.status === "rejected" && memory.rejection_reason && (
        <div className="memory-note is-rejected">{t("timeCapsule.rejectionReason", { reason: memory.rejection_reason })}</div>
      )}
    </article>
  );
}
