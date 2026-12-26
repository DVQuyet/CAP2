import { useCallback, useEffect, useRef, useState } from "react";
import { getGeneralPosts } from "../../../api/memberService";
import { onSocketEvent } from "../../../services/socket";
import useAsyncData from "../../../shared/hooks/useAsyncData";
import { appendPage, nextCursorOf } from "../../../shared/utils/pagination";
import {
  addComment, applyLikeEvent, markCommentCounted, mergeFeedHead, patchPost, removePost, singlePostQuery,
} from "../model/postFeed.js";

const EMPTY_FEED = { posts: [], nextBeforeId: null };
const fetchFeed = (params) =>
  getGeneralPosts(params).then((data) => ({ posts: data.posts || [], nextBeforeId: nextCursorOf(data) }));
const fetchFirstPage = () => fetchFeed();

// Bảng tin: tải trang đầu, "Tải thêm", và vá feed theo sự kiện post_feed_updated.
// onCommentAdded(postId), onPostRemoved(postId): báo cho cửa sổ chi tiết đang mở.
export default function usePostFeed({ accountId, onCommentAdded, onPostRemoved, onError }) {
  const { data: feed, loading, error: loadError, reload, setData: setFeed } = useAsyncData(fetchFirstPage, {
    initialData: EMPTY_FEED,
  });
  const { posts, nextBeforeId } = feed;
  const [loadingMore, setLoadingMore] = useState(false);
  const countedCommentsRef = useRef(new Set());
  const refreshSeqRef = useRef(0);
  const latestRef = useRef({});
  useEffect(() => {
    latestRef.current = { posts, loadError, accountId, onCommentAdded, onPostRemoved };
  });

  const loadMore = useCallback(async () => {
    if (!nextBeforeId || loadingMore) return;
    setLoadingMore(true);
    try {
      const page = await fetchFeed({ beforeId: nextBeforeId });
      setFeed((current) => ({ posts: appendPage(current.posts, page.posts), nextBeforeId: page.nextBeforeId }));
    } catch (err) {
      onError(err);
    } finally {
      setLoadingMore(false);
    }
  }, [nextBeforeId, loadingMore, setFeed, onError]);

  // Làm mới phần đầu feed, không hiện khung chờ và không bỏ các trang đã tải.
  const refreshHead = useCallback(async () => {
    if (latestRef.current.loadError) {
      reload();
      return;
    }
    refreshSeqRef.current += 1;
    const seq = refreshSeqRef.current;
    const head = await fetchFirstPage();
    if (seq === refreshSeqRef.current) setFeed((current) => mergeFeedHead(current, head));
  }, [reload, setFeed]);

  const refreshPost = useCallback(async (postId) => {
    const query = singlePostQuery(latestRef.current.posts, postId);
    if (!query) return;
    const [post] = (await fetchFeed(query)).posts;
    if (String(post?.id) === String(postId)) setFeed((current) => patchPost(current, postId, () => post));
    else await refreshHead();
  }, [refreshHead, setFeed]);

  const updatePost = useCallback((postId, updates) => setFeed((current) => patchPost(current, postId, () => updates)), [setFeed]);
  const dropPost = useCallback((postId) => setFeed((current) => removePost(current, postId)), [setFeed]);
  const countComment = useCallback((postId, commentId) => {
    if (markCommentCounted(countedCommentsRef.current, commentId)) setFeed((current) => addComment(current, postId));
  }, [setFeed]);

  useEffect(() => onSocketEvent("post_feed_updated", (payload) => {
    const postId = payload?.post_id;
    const latest = latestRef.current;
    // Làm mới nền thất bại thì giữ feed đang xem; lần tải sau sẽ bù.
    const ignoreError = () => {};
    if (payload?.action === "like_updated") {
      setFeed((current) => applyLikeEvent(current, payload, latest.accountId));
    } else if (payload?.action === "comment_added") {
      countComment(postId, payload.comment_id);
      latest.onCommentAdded(postId);
    } else if (payload?.action === "post_deleted") {
      dropPost(postId);
      latest.onPostRemoved(postId);
    } else if (payload?.action === "post_updated") {
      refreshPost(postId).catch(ignoreError);
    } else {
      refreshHead().catch(ignoreError);
    }
  }), [setFeed, countComment, dropPost, refreshPost, refreshHead]);

  return { posts, nextBeforeId, loading, loadError, reload, loadingMore, loadMore, refreshHead, updatePost, dropPost, countComment };
}
