import { forwardRef } from "react";
import { buttonClass, isBlocked } from "./uiUtils";

// Nút dùng chung. variant: primary | secondary | ghost | danger | gold; size: sm | md | lg.
// busy: giữ nguyên chiều rộng và focus, hiện vòng quay, chặn kích hoạt (aria-busy + aria-disabled, không dùng disabled).
// solid: chỉ với danger, nền đặc cho nút xác nhận phá hủy trong hộp thoại.
// pressed: nút bật/tắt (aria-pressed). Mặc định type="button"; chỉ nút gửi form truyền type="submit".
const Button = forwardRef(function Button(
  { variant = "secondary", size = "md", busy = false, disabled = false, pressed, icon, solid = false, type = "button", className, onClick, children, ...rest },
  ref,
) {
  const blocked = isBlocked({ disabled, busy });
  return (
    <button
      ref={ref}
      type={type}
      className={buttonClass({ variant, size, solid, className })}
      disabled={disabled}
      aria-busy={busy ? "true" : undefined}
      aria-disabled={busy ? "true" : undefined}
      aria-pressed={pressed}
      onClick={blocked ? (event) => event.preventDefault() : onClick}
      {...rest}
    >
      {icon ? <span className="material-symbols-outlined" aria-hidden="true">{icon}</span> : null}
      {children}
    </button>
  );
});

export default Button;
