import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { submitMaterial } from "../../../api/memberService";
import useDelayedAction from "../../../shared/hooks/useDelayedAction";
import useRequestScope from "../../../shared/hooks/useRequestScope";
import { friendlyErrorMessage } from "../../../shared/utils/friendlyError";
import { emptyPostForm, isSamePost, postFormForType, preparePost } from "../model/generalPosts.js";

export default function usePostComposer(t, refreshHead, showFeedError) {
  const [searchParams, setSearchParams] = useSearchParams();
  const [showAddModal, setShowAddModal] = useState(false);
  // ?compose=1 mở form đăng bài (chỉnh state lúc render thay cho effect).
  const composeRequested = searchParams.get("compose") === "1";
  const [composeSeen, setComposeSeen] = useState(false);
  if (composeRequested !== composeSeen) {
    setComposeSeen(composeRequested);
    if (composeRequested) setShowAddModal(true);
  }
  const [form, setForm] = useState(emptyPostForm);
  const [formError, setFormError] = useState("");
  const [formNotice, setFormNotice] = useState("");
  const [submitting, setSubmitting] = useState(false);
  // Mỗi lần mở form là một phạm vi: kết quả và hẹn giờ đóng của lần trước không đụng tới form mở lại.
  const { scope, isCurrent } = useRequestScope(showAddModal);
  const closeLater = useDelayedAction(showAddModal);

  const changeFormField = (field, value) => {
    setForm((current) => ({ ...current, [field]: value }));
    setFormError("");
    setFormNotice("");
  };

  const closeAddModal = () => {
    setShowAddModal(false);
    setFormError("");
    setFormNotice("");
    if (searchParams.get("compose")) {
      const nextParams = new URLSearchParams(searchParams);
      nextParams.delete("compose");
      nextParams.delete("event");
      setSearchParams(nextParams, { replace: true });
    }
  };

  const openAddModal = (type = "story") => {
    setForm((current) => postFormForType(current, type));
    setFormError("");
    setFormNotice("");
    setShowAddModal(true);
  };

  const handleSubmitPost = async (event) => {
    event.preventDefault();
    const { error, description, content, imageUrl, postType } = preparePost(form, t);
    if (!postType) {
      setFormError(error);
      return;
    }

    setSubmitting(true);
    setFormError("");
    setFormNotice("");
    try {
      const result = await submitMaterial({
        description,
        content: content || description,
        image_url: postType === "media" ? imageUrl : "",
        media_type: form.media_type || "",
      });
      setForm((current) => (isSamePost(current, form) ? emptyPostForm : current));
      if (isCurrent(scope)) setFormNotice(result.message || t("posts.messages.postSuccess"));
      // Bài đã lưu: làm mới feed lỗi thì báo ngoài danh sách, không báo là gửi bài lỗi.
      await refreshHead().catch(showFeedError);
      if (isCurrent(scope)) closeLater(closeAddModal, 700);
    } catch (err) {
      setFormError(friendlyErrorMessage(err, t));
    } finally {
      setSubmitting(false);
    }
  };

  return {
    showAddModal, form, formError, formNotice, submitting, searchParams,
    changeFormField, closeAddModal, openAddModal, handleSubmitPost,
  };
}
