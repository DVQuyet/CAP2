import { useEffect, useRef } from "react";

// Thông báo của biểu mẫu, đặt ngay trên nút gửi. Khi hiện ra thì kéo vào tầm nhìn và trình đọc màn hình đọc lên.
export default function FormAlert({ message, className }) {
  const ref = useRef(null);
  useEffect(() => {
    if (message) ref.current?.scrollIntoView({ block: "nearest" });
  }, [message]);

  if (!message) return null;
  return <div ref={ref} className={className} role="alert">{message}</div>;
}
