import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { buildDocumentTitle, pageTitleKey } from "./pageTitle";

// Đặt tiêu đề thẻ trình duyệt theo mục menu đang mở; đổi trang hoặc đổi ngôn ngữ thì đặt lại.
// Rời layout (về trang chủ, trang đăng nhập) thì trả lại tiêu đề có trước khi vào.
export function useDocumentTitle(menu) {
  const { pathname } = useLocation();
  const { t, i18n } = useTranslation();

  useEffect(() => {
    const original = document.title;
    return () => {
      document.title = original;
    };
  }, []);

  useEffect(() => {
    const key = pageTitleKey(menu, pathname);
    document.title = buildDocumentTitle(key ? t(key) : "", t("layout.brand"));
  }, [menu, pathname, t, i18n.language]);
}
