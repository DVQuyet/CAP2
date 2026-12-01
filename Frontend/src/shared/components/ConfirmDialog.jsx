import { useRef } from "react";
import { useTranslation } from "react-i18next";
import Button from "./ui/Button";
import Modal from "./ui/Modal";

// Hộp xác nhận (alertdialog) dựng trên Modal dùng chung. Esc, bấm nền và nút Hủy đều trả false.
// Xác nhận bỏ thay đổi không truyền dirty nên không hỏi lặp. Focus mở vào nút Hủy (an toàn hơn cho thao tác nguy hiểm).
export default function ConfirmDialog({ title, message, confirmText, cancelText, tone = "default", onResolve }) {
  const { t } = useTranslation();
  const cancelRef = useRef(null);
  const danger = tone === "danger";

  return (
    <Modal
      open
      top
      size="sm"
      role="alertdialog"
      title={title || t("common.confirm.title")}
      description={message}
      showClose={false}
      initialFocusRef={cancelRef}
      onClose={() => onResolve(false)}
      footer={(
        <>
          <Button ref={cancelRef} variant="secondary" data-modal-close onClick={() => onResolve(false)}>
            {cancelText || t("common.confirm.cancel")}
          </Button>
          <Button variant={danger ? "danger" : "primary"} solid={danger} onClick={() => onResolve(true)}>
            {confirmText || t("common.confirm.ok")}
          </Button>
        </>
      )}
    />
  );
}
