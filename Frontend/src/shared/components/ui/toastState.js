// Trạng thái hàng đợi toast (hàm thuần, test được). Tối đa MAX_TOASTS cái; cái mới đẩy cái cũ nhất ra.
export const MAX_TOASTS = 4;

export function toastReducer(state, action) {
  switch (action.type) {
    case "add": {
      const next = [...state.filter((item) => item.id !== action.toast.id), action.toast];
      return next.length > MAX_TOASTS ? next.slice(next.length - MAX_TOASTS) : next;
    }
    case "update":
      return state.map((item) => (item.id === action.id ? { ...item, ...action.patch } : item));
    case "dismiss":
      return state.filter((item) => item.id !== action.id);
    case "clear":
      return [];
    default:
      return state;
  }
}

// Tách toast thành hai vùng live: lỗi (role="alert") và còn lại (role="status").
export function splitByRole(toasts) {
  return {
    alerts: toasts.filter((item) => item.tone === "error"),
    statuses: toasts.filter((item) => item.tone !== "error"),
  };
}
