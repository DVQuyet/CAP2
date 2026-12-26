import { useMemo } from "react";
import { useTranslation } from "react-i18next";

// Định dạng số theo ngôn ngữ đang chọn: 1.248 / 68,4 (vi), 1,248 / 68.4 (en).
export default function useNumber() {
  const { i18n } = useTranslation();
  const locale = i18n.language?.startsWith("en") ? "en-US" : "vi-VN";
  return useMemo(() => {
    const formatter = new Intl.NumberFormat(locale);
    return (value) => formatter.format(value);
  }, [locale]);
}
