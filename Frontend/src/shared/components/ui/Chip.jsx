import { forwardRef } from "react";
import { chipClass, isBlocked } from "./uiUtils";

// Chip bấm được (gợi ý câu hỏi, lựa chọn khi hỏi lại, bộ lọc). `hint` là phần phân biệt như "1958 · đời 4".
// selected: chip bật/tắt (aria-pressed); chỉ truyền khi chip thật sự là công tắc. busy: chặn bấm lặp, giữ chỗ.
const Chip = forwardRef(function Chip(
  { label, hint, icon, selected, block = false, busy = false, disabled = false, type = "button", className, onClick, children, ...rest },
  ref,
) {
  const blocked = isBlocked({ disabled, busy });
  return (
    <button
      ref={ref}
      type={type}
      className={chipClass({ block, className })}
      disabled={disabled}
      aria-pressed={selected}
      aria-busy={busy ? "true" : undefined}
      aria-disabled={busy ? "true" : undefined}
      onClick={blocked ? (event) => event.preventDefault() : onClick}
      {...rest}
    >
      {icon ? <span className="ui-chip__icon material-symbols-outlined" aria-hidden="true">{icon}</span> : null}
      <span className="ui-chip__label">{label ?? children}</span>
      {hint ? <span className="ui-chip__hint">{hint}</span> : null}
    </button>
  );
});

export default Chip;
