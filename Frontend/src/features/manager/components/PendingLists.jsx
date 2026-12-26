import { withMediaAccess } from "../../../shared/utils/media";
import { avatarInitial, formatDate, fullName } from "../utils/managerData";
import { isVideoUrl, safeText } from "../model/pendingApprovals.js";

function MediaPreview({ url, type = "", t }) {
  if (!url) return null;

  const isImage = type === "image" || /\.(png|jpg|jpeg|gif|webp|avif)(\?|#|$)/i.test(url);
  const isVideo = type === "video" || isVideoUrl(url);

  return (
    <a
      className="pending-pro-thumb-link"
      href={url}
      target="_blank"
      rel="noreferrer"
      title={t("manager.pending.items.openAttachment")}
    >
      {isVideo ? (
        <video className="pending-pro-thumb" src={url} muted playsInline preload="metadata" />
      ) : isImage ? (
        <img className="pending-pro-thumb" src={url} alt="" />
      ) : (
        <span className="pending-pro-file material-symbols-outlined">
          {type === "audio" ? "graphic_eq" : "attach_file"}
        </span>
      )}
    </a>
  );
}

export function PendingUsers({ filteredUsers, actingId, approveUser, rejectUser, t }) {
  return (
    <>
      {filteredUsers.map((user) => (
        <article key={user.account_id} className="pending-pro-item">
          <div className="pending-pro-main">
            <div className="pending-pro-avatar">{avatarInitial(user)}</div>

            <div className="pending-pro-info">
              <span className="pending-pro-type">{t("manager.pending.tabs.users")}</span>
              <h4>{fullName(user)}</h4>
              <p>{safeText(user.email, t("manager.pending.items.emailPlaceholder"))}</p>

              <div className="pending-pro-meta">
                <span>{t("common.birthDate")}: {formatDate(user.birth_date)}</span>
                {user.hometown && <span>{t("common.hometown")}: {user.hometown}</span>}
              </div>
            </div>
          </div>

          <div className="pending-pro-actions">
            <button
              className="pending-pro-approve"
              type="button"
              disabled={actingId === `user-${user.account_id}`}
              onClick={() => approveUser(user)}
            >
              <span className="material-symbols-outlined">check_circle</span>
              {t("common.approve")}
            </button>

            <button
              className="pending-pro-reject"
              type="button"
              disabled={actingId === `user-${user.account_id}`}
              onClick={() => rejectUser(user)}
            >
              <span className="material-symbols-outlined">cancel</span>
              {t("common.reject")}
            </button>
          </div>
        </article>
      ))}

      {!filteredUsers.length && (
        <div className="pending-pro-empty">
          <span className="material-symbols-outlined">verified</span>
          {t("manager.pending.empty.users")}
        </div>
      )}
    </>
  );
}

export function PendingPosts({ filteredPosts, actingId, approvePost, rejectPost, t }) {
  return (
    <>
      {filteredPosts.map((post) => (
        <article key={post.post_id} className="pending-pro-item">
          <div className="pending-pro-main">
            <MediaPreview url={withMediaAccess(post.image_url)} type={isVideoUrl(post.image_url) ? "video" : "image"} t={t} />

            {!post.image_url && (
              <div className="pending-pro-avatar pending-pro-avatar-soft">
                <span className="material-symbols-outlined">article</span>
              </div>
            )}

            <div className="pending-pro-info">
              <span className="pending-pro-type">{t("manager.pending.tabs.posts")}</span>
              <h4>{post.author_name || post.author_email || t("manager.pending.items.author")}</h4>

              <p className="pending-pro-preview">
                {post.description || post.content || t("manager.pending.items.noContent")}
              </p>

              {post.image_url && (
                <a
                  className="pending-pro-link"
                  href={withMediaAccess(post.image_url)}
                  target="_blank"
                  rel="noreferrer"
                >
                  {post.image_url}
                </a>
              )}

              <div className="pending-pro-meta">
                <span>{formatDate(post.created_at)}</span>
              </div>
            </div>
          </div>

          <div className="pending-pro-actions">
            <button
              className="pending-pro-approve"
              type="button"
              disabled={actingId === `post-${post.post_id}`}
              onClick={() => approvePost(post)}
            >
              <span className="material-symbols-outlined">check_circle</span>
              {t("manager.pending.actions.approvePost")}
            </button>

            <button
              className="pending-pro-reject"
              type="button"
              disabled={actingId === `post-${post.post_id}`}
              onClick={() => rejectPost(post.post_id)}
            >
              <span className="material-symbols-outlined">cancel</span>
              {t("common.reject")}
            </button>
          </div>
        </article>
      ))}

      {!filteredPosts.length && (
        <div className="pending-pro-empty">
          <span className="material-symbols-outlined">verified</span>
          {t("manager.pending.empty.posts")}
        </div>
      )}
    </>
  );
}

export function PendingMemories({ filteredMemories, actingId, approveMemory, rejectMemory, t }) {
  return (
    <>
      {filteredMemories.map((memory) => (
        <article key={memory.id} className="pending-pro-item">
          <div className="pending-pro-main">
            <MediaPreview url={withMediaAccess(memory.media_url)} type={memory.media_type} t={t} />

            {!memory.media_url && (
              <div className="pending-pro-avatar pending-pro-avatar-soft">
                <span className="material-symbols-outlined">collections_bookmark</span>
              </div>
            )}

            <div className="pending-pro-info">
              <span className="pending-pro-type">{t("manager.pending.tabs.memories")}</span>
              <h4>{memory.title || t("manager.pending.tabs.memories")}</h4>
              <p>{memory.author_name || t("manager.pending.items.author")}</p>

              <p className="pending-pro-preview">
                {memory.content || memory.original_filename || t("manager.pending.items.noContent")}
              </p>

              <div className="pending-pro-meta">
                <span>{formatDate(memory.created_at)}</span>
                {memory.media_type && <span>{t("manager.pending.items.fileType")} {memory.media_type}</span>}
              </div>
            </div>
          </div>

          <div className="pending-pro-actions">
            <button
              className="pending-pro-approve"
              type="button"
              disabled={actingId === `memory-${memory.id}`}
              onClick={() => approveMemory(memory)}
            >
              <span className="material-symbols-outlined">check_circle</span>
              {t("manager.pending.actions.approveMemory")}
            </button>

            <button
              className="pending-pro-reject"
              type="button"
              disabled={actingId === `memory-${memory.id}`}
              onClick={() => rejectMemory(memory.id)}
            >
              <span className="material-symbols-outlined">cancel</span>
              {t("common.reject")}
            </button>
          </div>
        </article>
      ))}

      {!filteredMemories.length && (
        <div className="pending-pro-empty">
          <span className="material-symbols-outlined">verified</span>
          {t("manager.pending.empty.memories")}
        </div>
      )}
    </>
  );
}
