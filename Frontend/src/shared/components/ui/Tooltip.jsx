import { cloneElement, useId, useState } from "react";
import { cx } from "./uiUtils";

// Tooltip mô tả (không chứa thông tin thiết yếu). Rê hoặc focus mở, Esc đóng và giữ focus trên trigger.
//   <Tooltip content="Sao chép năm sinh"><IconButton icon="content_copy" label="Sao chép" /></Tooltip>
// `children` là MỘT phần tử tương tác; Tooltip thêm aria-describedby khi hộp đang hiện. placement: top | bottom.
// open (tùy chọn): ép hiện, dùng cho trang xem thử.
export default function Tooltip({ content, children, placement = "top", open, className }) {
  const id = `ui-tooltip-${useId().replace(/:/g, "")}`;
  const [hover, setHover] = useState(false);
  const [focus, setFocus] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const shown = open ?? ((hover || focus) && !dismissed);

  if (!content) return children;
  const trigger = cloneElement(children, { "aria-describedby": shown ? id : children.props["aria-describedby"] });
  return (
    <span
      className={cx("ui-tooltip", className)}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => { setHover(false); if (!focus) setDismissed(false); }}
      onFocus={() => setFocus(true)}
      onBlur={() => { setFocus(false); if (!hover) setDismissed(false); }}
      onKeyDown={(event) => {
        if (event.key === "Escape" && shown) {
          setDismissed(true);
          event.stopPropagation();
        }
      }}
    >
      {trigger}
      <span role="tooltip" id={id} className={cx("ui-tooltip__box", `ui-tooltip__box--${placement}`)} hidden={!shown}>
        {content}
      </span>
    </span>
  );
}
