import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import useLandingContent from "../features/public/landing/useLandingContent";
import { missingIcons, fullIconFontUrl } from "./iconFont";

const FULL_FONT_ID = "icon-font-full";
const LANDING_PATHS = ["/", "/tinh-nang", "/loi-ich", "/huong-dan"]; // các trang vẽ biểu tượng do admin gõ

// index.html chỉ tải các biểu tượng có trong mã. Admin gõ tự do tên biểu tượng ở trang giới thiệu,
// nên gặp tên nằm ngoài danh sách thì nạp thêm font đầy đủ, nếu không trang sẽ hiện chữ thô.
function LandingIconLoader() {
  const { content } = useLandingContent();

  useEffect(() => {
    const href = document.getElementById("icon-font")?.href;
    if (!href || document.getElementById(FULL_FONT_ID) || !missingIcons(content, href).length) return;
    const link = document.createElement("link");
    link.id = FULL_FONT_ID;
    link.rel = "stylesheet";
    link.href = fullIconFontUrl(href);
    document.head.appendChild(link);
  }, [content]);

  return null;
}

// Trong ba cổng thì không dựng, để không gọi thêm API nội dung trang giới thiệu.
export default function LandingIconFont() {
  const path = useLocation().pathname.replace(/\/+$/, "") || "/";
  return LANDING_PATHS.includes(path) ? <LandingIconLoader /> : null;
}
