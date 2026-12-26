import { useRef } from "react";
import { withMediaAccess } from "../../../shared/utils/media";
import useDialogFocus from "../../../shared/hooks/useDialogFocus.js";
import { buildPostDescription, formatDate, getAuthorName, isVideoMedia, postCardText } from "../model/generalPosts.js";

function getPostMediaUrl(post) {
  return withMediaAccess(String(post?.image_url || post?.media_url || "").trim());
}

function PostMedia({ url, mediaType = "", detail = false, t }) {
  if (!url) return null;
  if (isVideoMedia(url, mediaType)) {
    return (
      <video
        className={detail ? "post-detail-video" : "feed-post-video"}
        src={url}
        controls={detail}
        muted={!detail}
        playsInline
        preload="metadata"
      />
    );
  }
  return <img src={url} alt={t("posts.card.postMediaAlt")} loading="lazy" decoding="async" />;
}

export function PostCard({ post, onOpen, onLike, liking, onDelete, onEdit, canModify, t }) {
  const { title, text } = postCardText(post, t);
  const mediaUrl = getPostMediaUrl(post);

  return (
    <article className="feed-post-card">
      <header className="feed-post-author-row">
        <button type="button" className="feed-author-button" onClick={() => onOpen(post)}>
          <span className="feed-avatar">
            <img src="/logo.png" alt="" />
          </span>
          <span className="feed-author-text">
            <strong>{getAuthorName(post, t)}</strong>
            <time>{formatDate(post.created_at, t)}</time>
          </span>
        </button>
        {canModify && (
          <div className="feed-post-card-actions">
            <button type="button" className="feed-post-action-btn" onClick={() => onEdit(post)} title={t("posts.card.edit")} aria-label={t("posts.card.edit")}><span className="material-symbols-outlined">edit</span></button>
            <button type="button" className="feed-post-action-btn is-danger" onClick={() => onDelete(post.id)} title={t("posts.card.delete")} aria-label={t("posts.card.delete")}><span className="material-symbols-outlined">delete</span></button>
          </div>
        )}
      </header>

      <button type="button" className="feed-post-content-button" onClick={() => onOpen(post)}>
        {title ? <h3 className="feed-post-title">{title}</h3> : null}
        {text ? <p className="feed-post-text">{text}</p> : null}
      </button>

      {mediaUrl ? (
        <button type="button" className="feed-post-media" onClick={() => onOpen(post)}>
          <PostMedia url={mediaUrl} mediaType={post.media_type || post.mime_type || ""} t={t} />
        </button>
      ) : null}

      <div className="feed-post-stats">
        <span>{t("posts.card.likes", { count: Number(post.like_count || 0) })}</span>
        <span>{t("posts.card.comments", { count: Number(post.comment_count || 0) })}</span>
      </div>

      <div className="feed-post-actions">
        <button type="button" className={post.liked_by_me ? "is-liked" : ""} onClick={() => onLike(post)} disabled={liking}>
          <span className="material-symbols-outlined">{post.liked_by_me ? "favorite" : "favorite_border"}</span>
          <span>{t("posts.card.like")}</span>
        </button>
        <button type="button" onClick={() => onOpen(post)}>
          <span className="material-symbols-outlined">chat_bubble</span>
          <span>{t("posts.card.comment")}</span>
        </button>
        <button type="button" onClick={() => onOpen(post)}>
          <span className="material-symbols-outlined">visibility</span>
          <span>{t("posts.card.view")}</span>
        </button>
      </div>
    </article>
  );
}

function PostComments({ comments, commentsLoading, commentText, commentError, commenting, onCommentChange, onCommentSubmit, t }) {
  return (
    <section className="post-comments">
      <h3>{t("posts.modal.detail.comments")}</h3>
      {commentsLoading ? (
        <div className="post-empty-state">{t("posts.modal.detail.loadingComments")}</div>
      ) : comments.length === 0 ? (
        <div className="post-empty-state">{t("posts.modal.detail.noComments")}</div>
      ) : (
        <div className="post-comment-list">
          {comments.map((comment) => (
            <article className="post-comment" key={comment.id}>
              <strong>{comment.author_name || t("posts.modal.detail.member")}</strong>
              <p>{comment.content}</p>
              <time>{formatDate(comment.created_at, t)}</time>
            </article>
          ))}
        </div>
      )}

      <form className="post-comment-form" onSubmit={onCommentSubmit}>
        <textarea
          rows={3}
          value={commentText}
          onChange={(event) => onCommentChange(event.target.value)}
          placeholder={t("posts.modal.detail.commentPlaceholder")}
          disabled={commenting}
        />
        {commentError && <div className="post-form-message is-error">{commentError}</div>}
        <button type="submit" className="post-primary-btn" disabled={commenting}>
          {commenting ? t("common.submitting") : t("posts.modal.detail.submitComment")}
        </button>
      </form>
    </section>
  );
}

export function PostDetailModal({
  post,
  comments,
  commentsLoading,
  commentText,
  commentError,
  liking,
  commenting,
  onClose,
  onLike,
  onCommentChange,
  onCommentSubmit,
  t,
}) {
  const dialogRef = useRef(null);
  const handleKeyDown = useDialogFocus(dialogRef);
  if (!post) return null;

  return (
    <div className="post-modal-backdrop" onMouseDown={onClose}>
      <article ref={dialogRef} onKeyDown={handleKeyDown} className="post-modal post-detail-modal" role="dialog" aria-modal="true" onMouseDown={(event) => event.stopPropagation()}>
        <header className="post-modal-head">
          <div className="post-detail-title-row">
            <span className="feed-avatar is-small">
              <img src="/logo.png" alt="" />
            </span>
            <div>
              <h2>{getAuthorName(post, t)}</h2>
              <p>{formatDate(post.created_at, t)}</p>
            </div>
          </div>
          <button type="button" className="post-icon-btn" onClick={onClose} aria-label={t("common.close")}>
            <span className="material-symbols-outlined">close</span>
          </button>
        </header>

        <div className="post-detail-body">
          <h3>{buildPostDescription(post, t)}</h3>
          <p>{post.content || post.description || t("posts.card.imagePost")}</p>
        </div>

        {getPostMediaUrl(post) && (
          <div className="post-detail-image">
            <PostMedia url={getPostMediaUrl(post)} mediaType={post.media_type || post.mime_type || ""} detail t={t} />
          </div>
        )}

        <div className="post-detail-toolbar">
          <button type="button" className={`post-like-btn ${post.liked_by_me ? "is-liked" : ""}`} onClick={() => onLike(post)} disabled={liking}>
            <span className="material-symbols-outlined">{post.liked_by_me ? "favorite" : "favorite_border"}</span>
            <span>{t("posts.card.likes", { count: Number(post.like_count || 0) })}</span>
          </button>
          <div className="post-comment-count">
            <span className="material-symbols-outlined">chat_bubble</span>
            <span>{t("posts.card.comments", { count: Number(post.comment_count || 0) })}</span>
          </div>
        </div>

        <PostComments
          comments={comments}
          commentsLoading={commentsLoading}
          commentText={commentText}
          commentError={commentError}
          commenting={commenting}
          onCommentChange={onCommentChange}
          onCommentSubmit={onCommentSubmit}
          t={t}
        />
      </article>
    </div>
  );
}
