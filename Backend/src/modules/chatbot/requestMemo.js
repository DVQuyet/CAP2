// Nhớ kết quả đọc DB trong phạm vi MỘT yêu cầu, để các bước của một lượt hỏi dùng chung thay vì đọc lại.
// Kho nằm trong AsyncLocalStorage, mất theo yêu cầu: không giữ dữ liệu người dùng giữa hai yêu cầu.
const { AsyncLocalStorage } = require('async_hooks');

const storage = new AsyncLocalStorage();

const runWithRequestMemo = (fn) => storage.run(new Map(), fn);

// Ngoài yêu cầu (test, công cụ nội bộ) thì luôn gọi load(). Lần đọc lỗi không được nhớ.
function oncePerRequest(key, load) {
    const memo = storage.getStore();
    if (!memo) return load();
    if (!memo.has(key)) {
        const pending = load();
        memo.set(key, pending);
        pending.catch(() => memo.delete(key));
    }
    return memo.get(key);
}

module.exports = { runWithRequestMemo, oncePerRequest };
