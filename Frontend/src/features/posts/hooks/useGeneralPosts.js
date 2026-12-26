import { useCallback, useMemo, useState } from "react";
import { deletePost, togglePostLike } from "../../../api/memberService";
import { friendlyErrorMessage } from "../../../shared/utils/friendlyError";
import { useConfirm } from "../../../shared/components/confirmContext.js";
import { isAwaitingReview } from "../../../shared/utils/contentReview.js";
import useClanContentActor from "../../../shared/hooks/useClanContentActor.js";
import usePostComments from "../hooks/usePostComments.js";
import usePostFeed from "../hooks/usePostFeed.js";

function usePostActions({ t, commentBox, closePost, updatePost, dropPost, setError }) {
  const confirm = useConfirm();
  const { isOpen: isPostOpen } = commentBox;
  const [likingPostId, setLikingPostId] = useState(null);
  const [editingPost, setEditingPost] = useState(null);
  const [reviewNotice, setReviewNotice] = useState(false);

  const handleToggleLike = async (post) => {
    setLikingPostId(post.id);
    try {
      const result = await togglePostLike(post.id);
      updatePost(post.id, {
        liked_by_me: result.liked,
        like_count: result.like_count,
      });
    } catch (err) {
      const message = friendlyErrorMessage(err, t);
      // Hiện cả trong cửa sổ chi tiết và ngoài danh sách bài (bấm thích ở feed trước đây lỗi im lặng).
      commentBox.setError(message);
      setError(message);
    } finally {
      setLikingPostId(null);
    }
  };

  const handleDeletePost = async (postId) => {
    if (!await confirm({ message: t("posts.messages.confirmDelete"), tone: "danger" })) return;
    try {
      await deletePost(postId);
      dropPost(postId);
      if (isPostOpen(postId)) closePost();
    } catch (err) {
      setError(friendlyErrorMessage(err, t));
    }
  };

  // Bài phải duyệt lại thì rời bảng tin (máy chủ chỉ trả bài đã duyệt); người viết theo dõi ở trang bài đã gửi.
  const handlePostSaved = (values, result) => {
    const awaiting = isAwaitingReview(result);
    if (awaiting) dropPost(editingPost.id);
    else updatePost(editingPost.id, values);
    setReviewNotice(awaiting);
    setEditingPost(null);
  };

  return {
    likingPostId, editingPost, setEditingPost, reviewNotice,
    handleToggleLike, handleDeletePost, handlePostSaved,
  };
}

export default function useGeneralPosts(t) {
  const [error, setError] = useState("");
  const [selectedPost, setSelectedPost] = useState(null);
  const contentActor = useClanContentActor();
  const commentBox = usePostComments();
  const { isOpen: isPostOpen, close: closeComments } = commentBox;
  const showFeedError = useCallback((err) => setError(friendlyErrorMessage(err, t)), [t]);
  const closePost = useCallback(() => {
    closeComments();
    setSelectedPost(null);
  }, [closeComments]);
  const {
    posts, nextBeforeId, loading, loadError, reload: loadPosts, loadingMore, loadMore: loadMorePosts,
    refreshHead, updatePost, dropPost, countComment,
  } = usePostFeed({
    accountId: contentActor?.accountId,
    onCommentAdded: commentBox.refresh,
    onPostRemoved: (postId) => {
      if (isPostOpen(postId)) closePost();
    },
    onError: showFeedError,
  });
  const selectedPostData = useMemo(
    () => (selectedPost ? posts.find((post) => post.id === selectedPost.id) || selectedPost : null),
    [posts, selectedPost],
  );

  const openPost = (post) => {
    setSelectedPost(post);
    commentBox.open(post.id);
  };

  const handleSubmitComment = async (event) => {
    event.preventDefault();
    if (!selectedPostData) return;
    const postId = selectedPostData.id;
    const comment = await commentBox.submit(postId);
    if (comment) countComment(postId, comment.id);
  };

  const actions = usePostActions({ t, commentBox, closePost, updatePost, dropPost, setError });

  return {
    error, contentActor, commentBox, showFeedError, closePost, posts,
    nextBeforeId, loading, loadError, loadPosts, loadingMore, loadMorePosts,
    refreshHead, selectedPostData, openPost, handleSubmitComment, ...actions,
  };
}
