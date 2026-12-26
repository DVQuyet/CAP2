import { useMemo, useState } from "react";
import { apiRequest } from "../../../services/api";
import { uploadImage } from "../../../api/memberService";
import { friendlyErrorMessage } from "../../../shared/utils/friendlyError";
import { notify } from "../../../shared/utils/toast";
import { getMediaKind } from "../model/memoryAlbum.js";
import { emptyForm, getMemoryFormError, getMemoryPayload, getReaderKey, getUploadedMedia, toggleFormReader } from "../model/memoryForm.js";
import { privateQuotaError, quotaNumbers } from "../model/privateQuota.js";
import useMemoryCapture from "./useMemoryCapture.js";

function useMemoryAttachment(t, setForm, setError, setMessage) {
  const [filePreview, setFilePreview] = useState(null);
  const [uploading, setUploading] = useState(false);

  const uploadMemoryBlob = async (blob, filename) => {
    if (!blob) return false;
    setUploading(true);
    setError("");
    setMessage("");
    try {
      // Dùng cùng pattern với upload ảnh profile: field "image", endpoint /api/upload
      const file = blob instanceof File ? blob : new File([blob], filename, { type: blob.type || "application/octet-stream" });
      const result = await uploadImage(file, { usageType: "other" });

      const { mediaId, fullUrl } = getUploadedMedia(result);

      if (filePreview?.url) URL.revokeObjectURL(filePreview.url);
      const previewUrl = URL.createObjectURL(file);
      setFilePreview({ url: previewUrl, kind: getMediaKind(file), name: file.name });
      setForm((prev) => ({
        ...prev,
        media_id: mediaId,
        media_url: fullUrl,
        media_type: getMediaKind(file),
        mime_type: file.type,
        original_filename: file.name,
      }));
      setMessage(t("timeCapsule.messages.uploaded"));
      return true;
    } catch (err) {
      setError(friendlyErrorMessage(err, t));
      return false;
    } finally {
      setUploading(false);
    }
  };

  const handleFileChange = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    await uploadMemoryBlob(file, file.name);
    event.target.value = "";
  };

  const removeAttachedMedia = () => {
    if (filePreview?.url) URL.revokeObjectURL(filePreview.url);
    setFilePreview(null);
    setForm((prev) => ({
      ...prev,
      media_id: null,
      media_url: "",
      media_type: "text",
      mime_type: "",
      original_filename: "",
    }));
    setMessage("");
    setError("");
  };

  return { filePreview, uploading, uploadMemoryBlob, handleFileChange, removeAttachedMedia };
}

export default function useMemoryForm(t, { setError, setMessage, loadMemories }) {
  const [form, setForm] = useState(emptyForm);
  const choosingReaders = form.visibility === "selected";
  const [submitting, setSubmitting] = useState(false);
  const [privateQuota, setPrivateQuota] = useState(null);
  const attachment = useMemoryAttachment(t, setForm, setError, setMessage);
  const { filePreview, uploadMemoryBlob, removeAttachedMedia } = attachment;
  const capture = useMemoryCapture(t, setError, filePreview, uploadMemoryBlob);
  const { stopCameraStream } = capture;

  const visibilityOptions = useMemo(() => ([
    { value: "clan", label: t("timeCapsule.visibility.clan"), icon: "groups" },
    { value: "selected", label: t("timeCapsule.visibility.selected"), icon: "how_to_reg" },
    { value: "private", label: t("timeCapsule.visibility.private"), icon: "lock" },
  ]), [t]);

  const updateField = (field, value) => {
    setForm((prev) => ({ ...prev, [field]: value }));
    setError("");
    setMessage("");
    // Mức dùng chỉ cần khi chọn "Chỉ mình tôi"; tải lỗi thì ẩn dòng mức dùng, máy chủ vẫn kiểm khi gửi.
    if (field === "visibility" && value === "private") {
      apiRequest("/api/member/memories/private-quota")
        .then((result) => setPrivateQuota(quotaNumbers(result.quota)))
        .catch(() => setPrivateQuota(null));
    }
  };

  const toggleReader = (reader) => {
    const key = getReaderKey(reader);
    setForm((prev) => toggleFormReader(prev, reader, key));
    setError("");
    setMessage("");
  };

  const resetForm = () => {
    setForm(emptyForm);
    removeAttachedMedia();
    stopCameraStream();
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    const errorKey = getMemoryFormError(form, choosingReaders);
    if (errorKey) {
      setError(t(errorKey));
      return;
    }
    setSubmitting(true);
    setError("");
    setMessage("");
    try {
      const result = await apiRequest("/api/member/memories", {
        method: "POST",
        body: JSON.stringify(getMemoryPayload(form)),
      });
      const sentMessage = result.message || t("timeCapsule.messages.submitted");
      resetForm(); // xóa cả thông báo cũ nên phải gọi trước
      setMessage(sentMessage);
      notify(sentMessage, "success"); // dòng báo ở đầu trang, nút gửi ở xa phía dưới
      loadMemories();
    } catch (err) {
      const numbers = quotaNumbers(err?.data?.quota);
      if (numbers) setPrivateQuota(numbers);
      setError(privateQuotaError(err, t) || friendlyErrorMessage(err, t));
    } finally {
      setSubmitting(false);
    }
  };

  return {
    form, choosingReaders, submitting, privateQuota, visibilityOptions, updateField, toggleReader, resetForm, handleSubmit,
    filePreview, uploading: attachment.uploading, handleFileChange: attachment.handleFileChange, removeAttachedMedia,
    capture,
  };
}
