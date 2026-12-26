import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { formatDate } from "../shared/utils/dateFormat";

// Đồng hồ tách riêng để nhịp mỗi giây chỉ vẽ lại dòng chữ này, không vẽ lại cả khung quản trị.
export default function AdminClock() {
  const { i18n } = useTranslation();
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  return <p>{now.toLocaleTimeString(i18n.language === "vi" ? "vi-VN" : "en-US")} | {formatDate(now, { language: i18n.language })}</p>;
}
