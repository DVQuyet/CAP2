import { useState } from "react";

const FALLBACK_IMAGE = "/backgroundbanner.webp";

// Ảnh ngoài (admin nhập hoặc kho ảnh) có thể đã bị gỡ: thay bằng ảnh nền sẵn có thay vì hiện biểu tượng ảnh hỏng.
// lazy: ảnh nằm dưới màn hình đầu, cuộn gần tới mới tải. Khung ảnh do CSS của trang giữ (aspect-ratio hoặc cỡ cố định).
export default function FallbackImage({ src, alt, className, lazy = false }) {
  const [failedSrc, setFailedSrc] = useState("");
  const shown = failedSrc === src ? FALLBACK_IMAGE : src;
  return <img className={className} loading={lazy ? "lazy" : undefined} decoding="async" src={shown} alt={alt} onError={() => setFailedSrc(src)} />;
}
