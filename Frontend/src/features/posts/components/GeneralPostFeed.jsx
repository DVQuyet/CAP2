import { Link } from "react-router-dom";
import LoadingState from "../../../shared/components/LoadingState";
import EmptyState from "../../../shared/components/EmptyState";
import ErrorState from "../../../shared/components/ErrorState";
import { canModifyPost } from "../model/postPermissions.js";
import { PostCard } from "./PostCards";

function FeedComposer({ onOpen, t }) {
  return (
    <section className="feed-composer-card">
      <div className="feed-composer-top">
        <span className="feed-avatar is-small">
          <img src="/logo.png" alt="" />
        </span>
        <button type="button" className="feed-composer-input" onClick={() => onOpen("story")}>
          {t("posts.composer.placeholder")}
        </button>
      </div>
      <div className="feed-composer-actions">
        <button type="button" onClick={() => onOpen("media")}>
          <span className="material-symbols-outlined">perm_media</span>
          {t("posts.composer.media")}
        </button>
        <button type="button" onClick={() => onOpen("story")}>
          <span className="material-symbols-outlined">history_edu</span>
          {t("posts.composer.story")}
        </button>
      </div>
    </section>
  );
}

export default function GeneralPostFeed({ feed, openAddModal, t }) {
  const {
    error, reviewNotice, loading, loadError, loadPosts, posts, openPost, handleToggleLike,
    likingPostId, handleDeletePost, setEditingPost, contentActor, nextBeforeId, loadMorePosts, loadingMore,
  } = feed;

  return (
    <div className="feed-layout">
      <main className="feed-main-column">
        <FeedComposer onOpen={openAddModal} t={t} />
        {error && <div className="post-form-message is-error">{error}</div>}
        {reviewNotice && (
          <div className="post-form-message is-success" role="status">
            {t("posts.messages.savedAwaitingReview")} <Link to="/user/submissions" style={{ textDecoration: "underline" }}>{t("posts.messages.viewSubmissions")}</Link>
          </div>
        )}

        {loading ? (
          <LoadingState variant="cards" count={2} />
        ) : loadError ? (
          <ErrorState error={loadError} onRetry={loadPosts} />
        ) : posts.length === 0 ? (
          <EmptyState icon="forum" title={t("posts.messages.noPosts")} />
        ) : (
          <div className="feed-post-list">
            {posts.map((post) => (
              <PostCard
                key={post.id}
                post={post}
                onOpen={openPost}
                onLike={handleToggleLike}
                liking={likingPostId === post.id}
                onDelete={handleDeletePost}
                onEdit={setEditingPost}
                canModify={canModifyPost(contentActor, post)}
                t={t}
              />
            ))}
            {nextBeforeId && (
              <button
                type="button"
                className="feed-load-more"
                onClick={loadMorePosts}
                disabled={loadingMore}
                style={{ margin: "12px auto", padding: "10px 20px", cursor: "pointer" }}
              >
                {loadingMore ? t("common.loading") : t("posts.messages.loadMore")}
              </button>
            )}
          </div>
        )}
      </main>

      <aside className="feed-right-panel">
        <section className="feed-mini-card">
          <h3>{t("posts.sidebar.title")}</h3>
          <p>{t("posts.sidebar.description")}</p>
          <button type="button" className="post-primary-btn" onClick={() => openAddModal("story")}>
            <span className="material-symbols-outlined">add</span>
            {t("posts.sidebar.addPost")}
          </button>
        </section>
      </aside>
    </div>
  );
}
