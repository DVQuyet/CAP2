import { badgeClass } from "./uiUtils";

// Huy hiệu tĩnh trong luồng đọc. tone: neutral | info | success | warning | error.
// busy: "đang cập nhật" dùng bộ ba info và dấu hiệu tĩnh (chấm), không phụ thuộc chuyển động.
export default function Badge({ tone = "neutral", busy = false, icon, className, children, ...rest }) {
  return (
    <span className={badgeClass({ tone: busy ? "info" : tone, className })} aria-busy={busy ? "true" : undefined} {...rest}>
      {busy ? <span className="ui-badge__dot" aria-hidden="true" /> : null}
      {icon && !busy ? <span className="material-symbols-outlined ui-badge__icon" aria-hidden="true">{icon}</span> : null}
      {children}
    </span>
  );
}
