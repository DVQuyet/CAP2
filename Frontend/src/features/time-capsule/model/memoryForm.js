export const emptyForm = {
  title: "",
  content: "",
  media_id: null,
  media_url: "",
  media_type: "text",
  mime_type: "",
  original_filename: "",
  visibility: "clan",
  scheduled_publish_at: "",
  readers: [],
};

export function getReaderKey(reader) {
  return `${reader.account_id || ""}:${reader.person_id || ""}`;
}

export function toggleFormReader(prev, reader, key) {
  const existing = new Set((prev.readers || []).map(getReaderKey));
  const nextReaders = existing.has(key)
    ? (prev.readers || []).filter((item) => getReaderKey(item) !== key)
    : [
        ...(prev.readers || []),
        {
          account_id: reader.account_id || null,
          person_id: reader.person_id || null,
        },
      ];
  return { ...prev, readers: nextReaders };
}

export function getMemoryFormError(form, choosingReaders) {
  const hasText = form.title.trim() || form.content.trim();
  if (!hasText && !form.media_id && !form.media_url) {
    return "timeCapsule.errors.emptySubmit";
  }
  if (choosingReaders && !(form.readers || []).length) {
    return "timeCapsule.errors.selectReader";
  }
  return null;
}

// Ô datetime-local cho giờ trên đồng hồ của người gửi, không kèm múi giờ; máy chủ hiểu giờ thiếu múi giờ là giờ Việt Nam.
// Gửi kèm múi giờ (UTC) để người đang ở nước ngoài hẹn đúng giờ họ gõ, và danh sách hiện lại đúng giờ đó.
export function getMemoryPayload(form) {
  const scheduled = form.scheduled_publish_at ? new Date(form.scheduled_publish_at) : null;
  const valid = scheduled && !Number.isNaN(scheduled.getTime());
  return { ...form, scheduled_publish_at: valid ? scheduled.toISOString() : form.scheduled_publish_at };
}

export function getUploadedMedia(result) {
  // result.imageUrl đã là URL đầy đủ từ backend (https://cap2-backend.onrender.com/api/media/ID)
  const mediaId = result.mediaId || result.media_id || null;
  const fullUrl = result.imageUrl || result.url || (mediaId ? `/api/media/${mediaId}` : "");
  return { mediaId, fullUrl };
}
