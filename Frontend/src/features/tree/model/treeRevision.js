// Đồng bộ cây khi nhiều người cùng sửa: các quyết định là hàm thuần để test được (tests/treeRevision.test.js).
// Máy chủ giữ một "số phiên bản cây" cho mỗi dòng họ; trình duyệt chỉ so bằng/khác với số của bản đang hiện.

export const REVISION_POLL_MS = 50000; // hỏi định kỳ khi tab đang hiện
export const REVISION_MIN_GAP_MS = 5000; // focus + visibilitychange nổ cùng lúc chỉ hỏi một lần
export const REVISION_RETRY_MS = 15000; // đã yêu cầu tải lại cho số này thì chờ chừng này mới yêu cầu lại
export const STALE_RECHECK_MS = 2000; // đang hoãn: xem lại người dùng còn bận không (không gọi mạng)

export function normalizeRevision(value) {
  return value === null || value === undefined || value === "" ? null : String(value);
}

// Người dùng đang làm dở việc gì đó mà tải lại cây sẽ làm mất hoặc làm giật.
export function isTreeBusy({ formOpen = false, saving = false, dragging = false, pendingLayout = false } = {}) {
  return Boolean(formOpen || saving || dragging || pendingLayout);
}

// "none": không làm gì; "reload": tải lại cây; "defer": hoãn, hiện dòng báo có nút Tải lại.
// force: socket báo có người sửa dữ liệu (kể cả khi máy chủ bản cũ không gửi kèm số).
export function decideRevisionAction({ known, incoming, busy = false, force = false } = {}) {
  const current = normalizeRevision(known);
  const next = normalizeRevision(incoming);
  const changed = force ? next === null || next !== current : next !== null && current !== null && next !== current;
  if (!changed) return "none";
  return busy ? "defer" : "reload";
}

export function shouldAskRevision({ visible, now, lastAskedAt = 0, minGapMs = REVISION_MIN_GAP_MS } = {}) {
  return Boolean(visible) && now - lastAskedAt >= minGapMs;
}

// Tránh gọi tải lại nhiều lần cho cùng một số khi lần tải trước còn đang chạy. Không có số (máy chủ bản cũ,
// người dùng bấm Tải lại) thì luôn cho gọi.
export function shouldRequestReload({ incoming, requested, now, retryMs = REVISION_RETRY_MS } = {}) {
  const next = normalizeRevision(incoming);
  if (next === null || !requested || requested.at === 0) return true;
  return next !== requested.revision || now - requested.at >= retryMs;
}

// Phân loại sự kiện socket "tree_updated":
//   ignore  - dòng họ khác, hoặc đổi bố cục mà máy chủ không gửi số
//   adopt   - đổi bố cục nối tiếp đúng bản đang hiện: bố cục đã được áp qua kênh riêng, chỉ ghi nhận số mới
//   check   - so số rồi quyết định tải lại hay hoãn (force = có người sửa dữ liệu; self = chính tài khoản này sửa)
export function classifyTreeEvent({ payload, clanId, known, selfAccountId } = {}) {
  if (payload?.clan_id && clanId && Number(payload.clan_id) !== Number(clanId)) return { kind: "ignore" };
  const incoming = normalizeRevision(payload?.revision);
  if (payload?.action === "tree_layout_updated") {
    if (incoming === null) return { kind: "ignore" };
    const previous = normalizeRevision(payload?.previous_revision);
    const current = normalizeRevision(known);
    if (previous !== null && previous === current) return { kind: "adopt", revision: incoming };
    return { kind: "check", incoming, force: false, self: false };
  }
  const actor = Number(payload?.actor_account_id);
  const self = Number.isFinite(actor) && selfAccountId != null && actor === Number(selfAccountId);
  return { kind: "check", incoming, force: true, self };
}
