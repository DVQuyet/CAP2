import { forwardRef } from "react";
import { useFieldContext } from "./fieldContext";
import { cx } from "./uiUtils";

// Ghép thuộc tính từ Field (nếu có) với props của ô. Props truyền tay thắng giá trị từ Field.
function useControlProps(props) {
  const field = useFieldContext();
  return {
    id: props.id ?? field?.id,
    "aria-describedby": props["aria-describedby"] ?? field?.describedby,
    "aria-invalid": props["aria-invalid"] ?? (props.invalid || field?.invalid ? "true" : undefined),
    required: props.required ?? field?.required,
    "aria-busy": field?.busy ? "true" : undefined,
  };
}

function strip({ invalid: _invalid, ...rest }) {
  return rest;
}

// Ô nhập một dòng. size: sm | md | lg (chiều cao 36/42/48px; chữ luôn ≥16px để iOS không tự phóng to).
// Trong Field đang busy ô chuyển sang chỉ đọc (vẫn giữ focus, không xê dịch).
export const Input = forwardRef(function Input({ size = "md", className, ...props }, ref) {
  const field = useFieldContext();
  const control = useControlProps(props);
  return (
    <input
      ref={ref}
      className={cx("ui-input", size !== "md" && `ui-input--${size}`, className)}
      {...strip(props)}
      {...control}
      readOnly={field?.busy ? true : props.readOnly}
    />
  );
});

// Ô chọn gốc (giữ nguyên bàn phím của trình duyệt), mũi tên vẽ bằng biểu tượng.
export const Select = forwardRef(function Select({ size = "md", className, children, ...props }, ref) {
  const field = useFieldContext();
  const control = useControlProps(props);
  return (
    <span className="ui-select">
      <select
        ref={ref}
        className={cx("ui-input", "ui-select__control", size !== "md" && `ui-input--${size}`, className)}
        {...strip(props)}
        {...control}
        disabled={props.disabled || field?.busy}
      >
        {children}
      </select>
      <span className="ui-select__icon material-symbols-outlined" aria-hidden="true">expand_more</span>
    </span>
  );
});

// Ô nhiều dòng; `rows` là số dòng tối thiểu, kéo dãn theo chiều dọc.
export const Textarea = forwardRef(function Textarea({ rows = 3, className, ...props }, ref) {
  const field = useFieldContext();
  const control = useControlProps(props);
  return (
    <textarea
      ref={ref}
      rows={rows}
      className={cx("ui-input", "ui-textarea", className)}
      {...strip(props)}
      {...control}
      readOnly={field?.busy ? true : props.readOnly}
    />
  );
});
