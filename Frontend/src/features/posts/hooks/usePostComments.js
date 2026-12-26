import { useCallback, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { addPostComment, getPostComments } from "../../../api/memberService";
import { friendlyErrorMessage } from "../../../shared/utils/friendlyError";
import { appendPage } from "../../../shared/utils/pagination";
import { fetchCommentsIfOpen } from "../model/postComments.js";

// Bình luận của bài đang mở. Phản hồi của bài đã rời đi không ghi đè bài đang xem.
export default function usePostComments() {
  const { t } = useTranslation();
  const openIdRef = useRef(null);
  const [comments, setComments] = useState([]);
  const [loading, setLoading] = useState(false);
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const isOpen = useCallback((postId) => String(openIdRef.current) === String(postId), []);

  const open = useCallback(async (postId) => {
    openIdRef.current = postId;
    setText("");
    setError("");
    setComments([]);
    setLoading(true);
    const result = await fetchCommentsIfOpen(postId, getPostComments, isOpen);
    if (!result) return;
    setComments(result.comments);
    if (result.error) setError(friendlyErrorMessage(result.error, t));
    setLoading(false);
  }, [isOpen, t]);

  const close = useCallback(() => {
    openIdRef.current = null;
  }, []);

  // Có bình luận mới qua socket: cập nhật tại chỗ, lỗi thì giữ danh sách đang có.
  const refresh = useCallback(async (postId) => {
    if (!isOpen(postId)) return;
    const result = await fetchCommentsIfOpen(postId, getPostComments, isOpen);
    if (result && !result.error) setComments(result.comments);
  }, [isOpen]);

  // Trả bình luận vừa tạo, hoặc null khi không gửi được.
  const submit = async (postId) => {
    const content = text.trim();
    if (!content) {
      setError(t("posts.messages.commentRequired"));
      return null;
    }
    setSubmitting(true);
    setError("");
    try {
      const { comment } = await addPostComment(postId, { content });
      if (isOpen(postId)) {
        setComments((current) => appendPage(current, [comment]));
        setText("");
      }
      return comment;
    } catch (err) {
      if (isOpen(postId)) setError(friendlyErrorMessage(err, t));
      return null;
    } finally {
      setSubmitting(false);
    }
  };

  return { comments, loading, text, setText, error, setError, submitting, isOpen, open, close, refresh, submit };
}
