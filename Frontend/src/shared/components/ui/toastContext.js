import { createContext, useContext } from "react";

export const ToastContext = createContext(null);

// const toast = useToast();
// toast.success("Đã sao chép"); toast.error("Không thể lưu", { action: { label: "Thử lại", onClick } });
// const id = toast.info("Đang lưu…", { busy: true }); ... toast.update(id, { tone: "success", message: "Đã lưu", busy: false });
// Mỗi hàm trả về id; toast.dismiss(id) đóng một cái, toast.clear() đóng hết.
export function useToast() {
  const toast = useContext(ToastContext);
  if (!toast) throw new Error("useToast phải nằm trong <ToastProvider>");
  return toast;
}
