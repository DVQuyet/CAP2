export function getStatusLabel(status, t) {
  if (status === "approved") return t("timeCapsule.status.approved");
  if (status === "rejected") return t("timeCapsule.status.rejected");
  return t("timeCapsule.status.pending");
}

export function getMediaKind(fileOrMemory) {
  const mime = String(fileOrMemory?.type || fileOrMemory?.mime_type || "").toLowerCase();
  const explicit = String(fileOrMemory?.media_type || "").toLowerCase();
  if (explicit === "image" || mime.startsWith("image/")) return "image";
  if (explicit === "video" || mime.startsWith("video/")) return "video";
  if (explicit === "audio" || mime.startsWith("audio/")) return "audio";
  return "text";
}

export function getVisibilityLabel(visibility, t) {
  if (visibility === "private") return t("timeCapsule.visibility.private");
  if (visibility === "selected") return t("timeCapsule.visibility.selected");
  return t("timeCapsule.visibility.clan");
}

export function getMemoryStats(memories) {
  const approved = memories.filter((item) => item.status === "approved").length;
  const pending = memories.filter((item) => item.status === "pending").length;
  const media = memories.filter((item) => item.media_id || item.media_url).length;
  return { approved, pending, media };
}

export function filterMemories(memories, filter) {
  if (filter === "all") return memories;
  return memories.filter((item) => item.status === filter);
}

export function getAlbumCounts(statusFilteredMemories) {
  return statusFilteredMemories.reduce((acc, item) => {
    const kind = getMediaKind(item);
    acc[kind] = (acc[kind] || 0) + 1;
    return acc;
  }, { image: 0, video: 0, audio: 0, text: 0 });
}

export function getAlbumMemories(statusFilteredMemories, albumCategory) {
  return statusFilteredMemories.filter((item) => getMediaKind(item) === albumCategory);
}

export const formatRecordingTime = (seconds) => {
  const safeSeconds = Math.max(0, Number(seconds) || 0);
  const minutes = Math.floor(safeSeconds / 60);
  const remainingSeconds = safeSeconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(remainingSeconds).padStart(2, "0")}`;
};
