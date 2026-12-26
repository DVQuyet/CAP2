// Góc nhìn riêng của từng người trên cây, nhớ ở trình duyệt theo tài khoản + dòng họ. Hàm thuần, không đụng localStorage.
// Nhánh đang gập đã có khóa riêng (treeCollapse.js: cap2.tree.collapsed.<tài khoản>.<dòng họ>); file này nhớ mức thu phóng
// bằng khóa cùng họ cap2.tree.view.<tài khoản>.<dòng họ>. Không gửi lên máy chủ, không phát cho người khác.
export const VIEW_MEMORY_VERSION = 1;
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

export function serializeViewMemory({ accountId, clanId, scale } = {}) {
  return JSON.stringify({ v: VIEW_MEMORY_VERSION, account: positiveId(accountId), clan: positiveId(clanId), scale: Number(scale) });
}

// Trả { scale } hoặc null. Bỏ qua khi: không có, hỏng, khác phiên bản, của tài khoản/dòng họ khác, mức thu phóng vô lý.
// Mức thu phóng ngoài [minScale, maxScale] được kéo về biên (đổi giữa điện thoại và máy tính).
export function parseViewMemory(raw, { accountId, clanId, minScale = 0.12, maxScale = 2.6 } = {}) {
  if (typeof raw !== "string" || !raw) return null;
  let data;
  try {
    data = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!data || typeof data !== "object" || Array.isArray(data) || data.v !== VIEW_MEMORY_VERSION) return null;
  if (!positiveId(accountId) || data.account !== positiveId(accountId) || !positiveId(clanId) || data.clan !== positiveId(clanId)) return null;
  if (typeof data.scale !== "number" || !Number.isFinite(data.scale) || data.scale <= 0) return null;
  return { scale: Math.min(maxScale, Math.max(minScale, data.scale)) };
}

// Mức thu phóng đang đúng bằng mức cây tự canh thì không có gì riêng để nhớ (mở lại ở cửa sổ cỡ khác vẫn canh vừa khung).
export function isDefaultScale(scale, fitScale, tolerance = 0.011) {
  const a = Number(scale);
  const b = Number(fitScale);
  return Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) <= tolerance;
}

// Đổi mức thu phóng của một khung nhìn {x, y, scale} mà giữ nguyên điểm đang ở giữa khung (size: { width, height }).
export function rescaleAroundCenter(fit, size, scale) {
  const from = Number(fit?.scale);
  const to = Number(scale);
  if (!(from > 0) || !(to > 0) || !Number.isFinite(to)) return fit;
  const centerX = (Number(size?.width) || 0) / 2;
  const centerY = (Number(size?.height) || 0) / 2;
  const ratio = to / from;
  return { x: centerX - (centerX - fit.x) * ratio, y: centerY - (centerY - fit.y) * ratio, scale: to };
}
