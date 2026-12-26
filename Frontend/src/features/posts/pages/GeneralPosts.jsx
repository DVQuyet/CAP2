import { useTranslation } from "react-i18next";
import AdminClanNotice from "../../../shared/components/AdminClanNotice";
import { isAdminWithoutClan } from "../../../shared/utils/adminClan.js";
import EditPostDialog from "../components/EditPostDialog";
import AddPostModal from "../components/AddPostModal";
import GeneralPostFeed from "../components/GeneralPostFeed";
import { PostDetailModal } from "../components/PostCards";
import useGeneralPosts from "../hooks/useGeneralPosts.js";
import usePostComposer from "../hooks/usePostComposer.js";
import "./GeneralPosts.css";

export default function GeneralPosts() {
  const { t } = useTranslation();
  const feed = useGeneralPosts(t);
  const {
    refreshHead, showFeedError, selectedPostData, commentBox, likingPostId, closePost,
    handleToggleLike, handleSubmitComment, editingPost, setEditingPost, handlePostSaved,
  } = feed;
  const {
    showAddModal, form, formError, formNotice, submitting, searchParams,
    changeFormField, closeAddModal, openAddModal, handleSubmitPost,
  } = usePostComposer(t, refreshHead, showFeedError);

  if (isAdminWithoutClan(feed.loadError)) return <AdminClanNotice clanListPath="/dashboard/posts" />;

  return (
    <div className="general-posts-page feed-page">
      <header className="general-posts-hero">
        <div>
          <span className="general-posts-kicker">{t("posts.sidebar.title")}</span>
          <h1>{t("posts.title")}</h1>
          <p>{t("posts.subtitle")}</p>
        </div>
      </header>

      <GeneralPostFeed feed={feed} openAddModal={openAddModal} t={t} />

      {showAddModal && (
        <AddPostModal
          form={form}
          error={formError}
          notice={formNotice}
          submitting={submitting}
          onChange={changeFormField}
          onClose={closeAddModal}
          onSubmit={handleSubmitPost}
          initialEventId={searchParams.get("event") || ""}
          t={t}
        />
      )}

      {selectedPostData && (
        <PostDetailModal
          post={selectedPostData}
          comments={commentBox.comments}
          commentsLoading={commentBox.loading}
          commentText={commentBox.text}
          commentError={commentBox.error}
          liking={likingPostId === selectedPostData.id}
          commenting={commentBox.submitting}
          onClose={closePost}
          onLike={handleToggleLike}
          onCommentChange={(value) => {
            commentBox.setText(value);
            commentBox.setError("");
          }}
          onCommentSubmit={handleSubmitComment}
          t={t}
        />
      )}

      {editingPost && <EditPostDialog key={editingPost.id} post={editingPost} onClose={() => setEditingPost(null)} onSaved={handlePostSaved} />}
    </div>
  );
}
