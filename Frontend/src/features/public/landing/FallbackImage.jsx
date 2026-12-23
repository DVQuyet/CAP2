import { useState } from "react";

const FALLBACK_IMAGE = "/backgroundbanner.webp";

// Ảnh ngoài (admin nhập hoặc kho ảnh) có thể đã bị gỡ: thay bằng ảnh nền sẵn có thay vì hiện biểu tượng ảnh hỏng.
export default function FallbackImage({ src, alt, className }) {
  const [failedSrc, setFailedSrc] = useState("");
  return <img className={className} src={failedSrc === src ? FALLBACK_IMAGE : src} alt={alt} onError={() => setFailedSrc(src)} />;
}
