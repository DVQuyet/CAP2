// Mức quyền xem đồ thị quan hệ của lượt hỏi hiện tại.
const { AsyncLocalStorage } = require('async_hooks');

// Người hỏi có được thấy quan hệ nhạy cảm (families.visibility = 'managers') không. Đặt một lần cho cả yêu cầu
// (runWithViewer) để mọi chỗ dùng đồ thị trong lượt hỏi đó đều thấy đúng phần được phép, giống cây gia phả.
const viewerContext = new AsyncLocalStorage();

function runWithViewer(viewer, fn) {
    return viewerContext.run({ canSeeSensitive: Boolean(viewer?.canSeeSensitive) }, fn);
}

// 'all' khi không có ngữ cảnh (công cụ nội bộ, test) để giữ hành vi cũ; 'public' với thành viên thường.
function currentTier() {
    const store = viewerContext.getStore();
    return store && store.canSeeSensitive === false ? 'public' : 'all';
}

module.exports = { runWithViewer, currentTier };
