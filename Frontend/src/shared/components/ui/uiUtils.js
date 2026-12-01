// Hàm thuần dùng chung cho bộ thành phần ui-* (ghép class, id nhãn/aria, chọn tab, thời gian toast).

export const BUTTON_VARIANTS = ["primary", "secondary", "ghost", "danger", "gold"];
export const SIZES = ["sm", "md", "lg"];
export const TONES = ["neutral", "info", "success", "warning", "error"];

// Ghép class bỏ giá trị rỗng: cx("a", false, "b") -> "a b".
export function cx(...parts) {
  return parts.filter(Boolean).join(" ");
}

// Class của nút. Cỡ md là mặc định nên không thêm class; biến thể lạ rơi về secondary.
export function buttonClass({ variant = "secondary", size = "md", icon = false, solid = false, className } = {}) {
  const safeVariant = BUTTON_VARIANTS.includes(variant) ? variant : "secondary";
  return cx("ui-btn", `ui-btn--${safeVariant}`, size !== "md" && SIZES.includes(size) && `ui-btn--${size}`, icon && "ui-btn--icon", solid && safeVariant === "danger" && "ui-btn--danger-solid", className);
}

// Class của chip. Trạng thái chọn dùng aria-pressed ở thẻ, không thêm class.
export function chipClass({ block = false, className } = {}) {
  return cx("ui-chip", block && "ui-chip--block", className);
}

export function badgeClass({ tone = "neutral", className } = {}) {
  return cx("ui-badge", `ui-badge--${TONES.includes(tone) ? tone : "neutral"}`, className);
}

// Nút đang chạy chỉ chặn kích hoạt, không dùng disabled để giữ focus.
export function isBlocked({ disabled, busy }) {
  return Boolean(disabled || busy);
}

// Id cho nhãn, gợi ý, lỗi của một ô nhập: fieldIds("f1") -> { control, hint, error }.
export function fieldIds(base) {
  return { control: base, hint: `${base}-hint`, error: `${base}-error` };
}

// Chuỗi aria-describedby: nối id gợi ý và lỗi đang hiện, cộng id do người gọi thêm.
export function describedBy({ ids, hasHint, hasError, extra }) {
  const list = [extra, hasHint && ids.hint, hasError && ids.error].filter(Boolean);
  return list.length ? list.join(" ") : undefined;
}

// Chỉ số tab kế tiếp khi bấm phím mũi tên/Home/End; bỏ qua tab vô hiệu. Trả -1 nếu không có tab dùng được.
export function nextTabIndex(items, current, key) {
  const enabled = items.map((item, index) => (item.disabled ? -1 : index)).filter((index) => index >= 0);
  if (!enabled.length) return -1;
  if (key === "Home") return enabled[0];
  if (key === "End") return enabled[enabled.length - 1];
  const at = enabled.indexOf(current);
  if (key === "ArrowRight") return enabled[(at + 1) % enabled.length];
  if (key === "ArrowLeft") return enabled[(at - 1 + enabled.length) % enabled.length];
  return current;
}

export function tabIds(base, id) {
  return { tab: `${base}-tab-${id}`, panel: `${base}-panel-${id}` };
}

// Toast: lỗi dùng role="alert", còn lại role="status".
export function toastRole(tone) {
  return tone === "error" ? "alert" : "status";
}

export const DEFAULT_TOAST_MS = 4000;

// Thời gian tự đóng (ms); 0 = giữ tới khi đóng. Có hành động, lỗi, đang chạy hoặc duration: 0 thì giữ.
export function toastDuration({ tone, action, busy, duration }) {
  if (duration === 0 || busy || action || tone === "error") return 0;
  return Number.isFinite(duration) && duration > 0 ? duration : DEFAULT_TOAST_MS;
}

// Ngăn xếp modal: chỉ modal trên cùng giữ focus và bẫy Tab.
export function pushStack(stack, id) {
  return stack.includes(id) ? stack : [...stack, id];
}
export function popStack(stack, id) {
  return stack.filter((item) => item !== id);
}
export function isTopOfStack(stack, id) {
  return stack.length > 0 && stack[stack.length - 1] === id;
}
