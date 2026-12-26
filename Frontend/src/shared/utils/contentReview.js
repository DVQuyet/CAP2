// Thành viên thường sửa bài viết / kỷ niệm đã duyệt thì máy chủ đưa về chờ duyệt và trả status: "pending".

export const isAwaitingReview = (result) => result?.status === "pending";

// Vá mục trong danh sách theo nội dung vừa lưu và trạng thái máy chủ trả.
export function applySavedEdit(item, values, result) {
  const status = result?.status || item.status;
  return { ...item, ...values, status, ...(status === "pending" ? { rejection_reason: null } : {}) };
}
