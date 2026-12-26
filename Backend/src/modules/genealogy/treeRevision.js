// Số phiên bản cây của từng dòng họ, giữ trong bộ nhớ tiến trình (không cần cột mới).
// Trình duyệt hỏi số này (GET /api/tree-revision) khi tab được mở lại và mỗi ~50 giây; số đổi mới tải lại cây.
// Số là mốc thời gian (ms) của lần ghi gần nhất nên luôn tăng. Dòng họ chưa ghi lần nào từ lúc tiến trình khởi động
// thì dùng mốc khởi động: máy chủ khởi động lại là số đổi, trình duyệt tải lại đúng một lần, không bao giờ nhận lại số cũ.
// Giới hạn: chỉ đường ghi đi qua bumpTreeRevision (emitTreeUpdated của socket/treeRealtime.js) mới làm số tăng.
const { createCache } = require('../../platform/cache');

const BOOT_REVISION = Date.now();
// Không TTL: số chỉ mất khi tiến trình dừng. max rộng hơn số dòng họ gói miễn phí phục vụ được.
const revisions = createCache('tree.revision', { max: 5000 });

function clanKey(clanId) {
    const id = Number(clanId);
    return Number.isInteger(id) && id > 0 ? id : null;
}

function currentNumber(key) {
    return revisions.get(key) ?? BOOT_REVISION;
}

// Trả chuỗi để trình duyệt chỉ so bằng/khác, không tính toán trên số.
function getTreeRevision(clanId) {
    const key = clanKey(clanId);
    return key === null ? null : String(currentNumber(key));
}

// Trả { previous, revision }: socket gửi cả hai để trình duyệt biết mình có sót lần ghi nào ở giữa không.
function bumpTreeRevision(clanId) {
    const key = clanKey(clanId);
    if (key === null) return null;
    const previous = currentNumber(key);
    const next = Math.max(Date.now(), previous + 1); // hai lần ghi cùng mili giây vẫn ra hai số khác nhau
    revisions.set(key, next);
    return { previous: String(previous), revision: String(next) };
}

module.exports = { getTreeRevision, bumpTreeRevision, BOOT_REVISION };
