// Máy trạng thái thuần cho useAsyncData: "đang tải" suy ra từ yêu cầu hiện tại
// chưa được trả lời, nên effect không phải gọi setState đồng bộ.

export function initialAsyncState(initialData = null) {
  return { data: initialData, error: null, request: null };
}

export function isAsyncLoading(state, request) {
  const done = state.request;
  return !done || done.loader !== request.loader || done.nonce !== request.nonce;
}

// Lỗi giữ lại dữ liệu cũ; thành công xoá lỗi.
export function settleAsyncState(state, request, outcome) {
  if (outcome.error !== undefined) return { ...state, error: outcome.error, request };
  return { data: outcome.data, error: null, request };
}

// Chạy loader và báo kết quả qua setState; bỏ qua khi yêu cầu đã cũ (isActive() = false).
export function runAsyncRequest(request, setState, isActive) {
  const apply = (outcome) => {
    if (isActive()) setState((state) => settleAsyncState(state, request, outcome));
  };
  return Promise.resolve()
    .then(() => request.loader())
    .then(
      (data) => apply({ data }),
      (error) => apply({ error: error ?? new Error("load failed") }),
    );
}

export function applyDataUpdate(state, update) {
  return { ...state, data: typeof update === "function" ? update(state.data) : update };
}
