// Link việc cũ `/member/tasks/:taskId` chuyển về trang việc của thành viên và giữ id qua ?taskId=.
const MEMBER_TASKS_PATH = "/user/tasks";

export function memberTaskLink(taskId) {
  const id = String(taskId ?? "").trim();
  return id ? `${MEMBER_TASKS_PATH}?taskId=${encodeURIComponent(id)}` : MEMBER_TASKS_PATH;
}

// Chuẩn hóa link thông báo kiểu cũ; link khác giữ nguyên.
export function normalizeLegacyTaskLink(linkUrl) {
  const match = /^\/member\/tasks(?:\/([^/?#]+))?(?:[?#].*)?$/.exec(String(linkUrl || ""));
  if (!match) return linkUrl;
  let id = match[1] || "";
  try {
    id = decodeURIComponent(id);
  } catch {
    id = "";
  }
  return memberTaskLink(id);
}
