// Góc nhìn riêng của từng người trên cây, nhớ ở trình duyệt theo tài khoản + dòng họ. Hàm thuần, không đụng localStorage.
// Nhánh đang gập đã có khóa riêng (treeCollapse.js: cap2.tree.collapsed.<tài khoản>.<dòng họ>); file này nhớ mức thu phóng và tâm
// bằng khóa cùng họ cap2.tree.view.<tài khoản>.<dòng họ>. Không gửi lên máy chủ, không phát cho người khác.
export const VIEW_MEMORY_VERSION = 2;
export const VIEW_MEMORY_PREFIX = "cap2.tree.view";

const positiveId = (value) => {
  const id = Number(value);
  return Number.isInteger(id) && id > 0 ? id : null;
};

// Thiếu tài khoản hoặc dòng họ thì không có khóa: không nhớ gì, tránh người chưa đăng nhập dùng chung một ô.
export function buildViewMemoryKey(accountId, clanId) {
  const account = positiveId(accountId);
  const clan = positiveId(clanId);
  return account && clan ? `${VIEW_MEMORY_PREFIX}.${account}.${clan}` : null;
}

export function serializeViewMemory({ accountId, clanId, scale, center } = {}) {
  return JSON.stringify({ v: VIEW_MEMORY_VERSION, account: positiveId(accountId), clan: positiveId(clanId), scale: Number(scale), center });
}

// V1 chỉ chứa mức thu phóng. Bỏ qua dữ liệu hỏng, sai tài khoản hoặc dòng họ.
// Mức thu phóng ngoài [minScale, maxScale] được kéo về biên (đổi giữa điện thoại và máy tính).
export function parseViewMemory(raw, { accountId, clanId, minScale = 0.12, maxScale = 2.6 } = {}) {
  if (typeof raw !== "string" || !raw) return null;
  let data;
  try {
    data = JSON.parse(raw);
  } catch {
    return null;
  }
  if (data?.v !== 1 && data?.v !== VIEW_MEMORY_VERSION) return null;
  if (!positiveId(accountId) || data.account !== positiveId(accountId) || !positiveId(clanId) || data.clan !== positiveId(clanId)) return null;
  if (typeof data.scale !== "number" || !Number.isFinite(data.scale) || data.scale <= 0) return null;
  const scale = Math.min(maxScale, Math.max(minScale, data.scale));
  if (data.v === 1 || data.center === undefined) return { scale };
  const { center } = data;
  if (!Number.isFinite(center?.x) || !Number.isFinite(center?.y)) return null;
  return { scale, center: { x: center.x, y: center.y } };
}

export function shouldClearView(action) {
  return action === "fitScreen" || action === "resetView";
}

export { isDefaultScale, rescaleAroundCenter, restoreView, treeCenter } from "./viewMemoryGeometry.js";
