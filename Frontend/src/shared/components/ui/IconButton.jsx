import { forwardRef } from "react";
import { buttonClass, isBlocked } from "./uiUtils";

// Nút chỉ có biểu tượng (vuông). `label` bắt buộc: là tên truy cập và tooltip gốc; glyph ẩn khỏi trình đọc.
const IconButton = forwardRef(function IconButton(
  { icon, label, variant = "ghost", size = "md", busy = false, disabled = false, pressed, type = "button", className, onClick, ...rest },
  ref,
) {
  const blocked = isBlocked({ disabled, busy });
  return (
    <button
      ref={ref}
      type={type}
      className={buttonClass({ variant, size, icon: true, className })}
      disabled={disabled}
      aria-label={label}
      title={label}
      aria-busy={busy ? "true" : undefined}
      aria-disabled={busy ? "true" : undefined}
      aria-pressed={pressed}
      onClick={blocked ? (event) => event.preventDefault() : onClick}
      {...rest}
    >
      <span className="material-symbols-outlined" aria-hidden="true">{icon}</span>
    </button>
  );
});

export default IconButton;
