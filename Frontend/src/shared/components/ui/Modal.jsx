import { useEffect, useId, useRef } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import useDismissable from "../../hooks/useDismissable";
import { FOCUSABLE_SELECTOR, nextFocusIndex } from "../../utils/focusTrap";
import IconButton from "./IconButton";
import { cx, isTopOfStack, popStack, pushStack } from "./uiUtils";

// Ngăn xếp modal đang mở: chỉ cái trên cùng bẫy Tab và nhận focus.
let stack = [];

function ModalBody({
  title, description, children, footer, size, role, dirty, onClose, backdrop, showClose, busy, initialFocusRef, closeLabel, className, top,
}) {
  const { t } = useTranslation();
  const id = `ui-modal-${useId().replace(/:/g, "")}`;
  const dialogRef = useRef(null);
  const titleRef = useRef(null);
  const { requestClose, backdropProps } = useDismissable();

  // Mở: nhớ nơi đang focus, khóa cuộn nền, đưa focus vào hộp. Đóng: trả focus (nếu nơi cũ còn).
  useEffect(() => {
    const trigger = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const overflow = document.body.style.overflow;
    stack = pushStack(stack, id);
    document.body.style.overflow = "hidden";
    const target = initialFocusRef?.current
      || dialogRef.current.querySelector(".ui-modal__body input, .ui-modal__body select, .ui-modal__body textarea, .ui-modal__body button, .ui-modal__body [href]")
      || titleRef.current;
    target?.focus();
    return () => {
      stack = popStack(stack, id);
      document.body.style.overflow = overflow;
      if (trigger && document.contains(trigger)) setTimeout(() => trigger.focus(), 0);
    };
  }, [id, initialFocusRef]);

  const handleKeyDown = (event) => {
    if (event.key !== "Tab" || !isTopOfStack(stack, id)) return;
    const nodes = Array.from(dialogRef.current.querySelectorAll(FOCUSABLE_SELECTOR));
    const next = nextFocusIndex(nodes.length, nodes.indexOf(document.activeElement), event.shiftKey);
    if (next < 0) return;
    event.preventDefault();
    nodes[next].focus();
  };

  const overlayProps = backdrop ? backdropProps(onClose, dirty) : {};
  return createPortal(
    <div className={cx("ui-modal-overlay", top && "ui-modal-overlay--top")} data-modal-overlay role="presentation" {...overlayProps}>
      <div
        ref={dialogRef}
        className={cx("ui-modal", `ui-modal--${size}`, className)}
        role={role}
        aria-modal="true"
        aria-labelledby={`${id}-title`}
        aria-describedby={description ? `${id}-desc` : undefined}
        onKeyDown={handleKeyDown}
      >
        <header className="ui-modal__head">
          <h2 className="ui-modal__title" id={`${id}-title`} ref={titleRef} tabIndex={-1}>{title}</h2>
          {showClose ? (
            <IconButton icon="close" label={closeLabel || t("ui.modal.close")} data-modal-close onClick={() => requestClose(onClose, dirty)} />
          ) : null}
        </header>
        {description ? <p className="ui-modal__desc" id={`${id}-desc`}>{description}</p> : null}
        <div className="ui-modal__body" aria-busy={busy ? "true" : undefined}>{children}</div>
        {footer ? <footer className="ui-modal__foot">{footer}</footer> : null}
      </div>
    </div>,
    document.body,
  );
}

// Hộp thoại dùng chung. Đóng (nút X, Esc, bấm nền) đi qua useDismissable: `dirty` (bool hoặc hàm) thì hỏi bỏ thay đổi trước.
// Cần nằm trong <ConfirmProvider>. role="alertdialog" cho hộp xác nhận. size: sm | md | lg. footer: hàng nút (Button).
// top: nổi trên các modal khác (hộp xác nhận mở từ trong modal).
// initialFocusRef: nút/ô nhận focus đầu tiên (xác nhận phá hủy nên trỏ vào nút Hủy).
export default function Modal({
  open, onClose, title, description, children, footer, size = "md", role = "dialog", dirty = false,
  dismissOnBackdrop = true, showClose = true, busy = false, initialFocusRef, closeLabel, className, top = false,
}) {
  if (!open) return null;
  return (
    <ModalBody
      title={title}
      description={description}
      footer={footer}
      size={size}
      role={role}
      dirty={dirty}
      onClose={onClose}
      backdrop={dismissOnBackdrop}
      showClose={showClose}
      busy={busy}
      initialFocusRef={initialFocusRef}
      closeLabel={closeLabel}
      className={className}
      top={top}
    >
      {children}
    </ModalBody>
  );
}
