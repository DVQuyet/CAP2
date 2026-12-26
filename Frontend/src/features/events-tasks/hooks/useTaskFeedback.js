import { useCallback, useEffect, useState } from "react";

export default function useTaskFeedback() {
  const [toast, setToast] = useState({ show: false, message: "", type: "success" });
  const [message, setMessageState] = useState("");
  const [error, setErrorState] = useState("");
  // Mỗi lần báo đều hiện toast, kể cả khi lặp lại cùng một thông báo (vd. gửi form trống hai lần).
  const setMessage = useCallback((value) => {
    setMessageState(value);
    if (value) setToast({ show: true, message: value, type: "success" });
  }, []);
  const setError = useCallback((value) => {
    setErrorState(value);
    if (value) setToast({ show: true, message: value, type: "error" });
  }, []);

  // Tự động tắt toast sau 3.5 giây
  useEffect(() => {
    if (toast.show) {
      const timer = setTimeout(() => {
        setToast(prev => ({ ...prev, show: false }));
      }, 3500);
      return () => clearTimeout(timer);
    }
  }, [toast.show]);

  return { toast, setToast, message, setMessage, error, setError };
}
