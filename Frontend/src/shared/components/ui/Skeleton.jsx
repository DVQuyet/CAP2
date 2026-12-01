import { useTranslation } from "react-i18next";
import { cx } from "./uiUtils";

// Khung chờ trang trí (aria-hidden). Dùng quanh vùng nội dung: <div aria-busy="true"><Skeleton lines={3} /></div>.
// shape: line (mặc định) | circle | block. Truyền width/height để khớp kích thước nội dung thật.
export default function Skeleton({ shape = "line", width, height, lines = 1, className, style }) {
  const base = cx("ui-skeleton", shape === "circle" && "ui-skeleton--circle", shape === "block" && "ui-skeleton--block", className);
  if (lines > 1) {
    return (
      <span className="ui-skeleton-lines" aria-hidden="true">
        {Array.from({ length: lines }, (_, index) => (
          <span key={index} className={base} style={{ width: index === lines - 1 ? "60%" : width, height, ...style }} />
        ))}
      </span>
    );
  }
  return <span className={base} style={{ width, height, ...style }} aria-hidden="true" />;
}

// Thông báo "Đang tải…" một lần cho trình đọc màn hình; đặt cạnh vùng aria-busy.
export function SkeletonStatus({ active = true }) {
  const { t } = useTranslation();
  return <span className="ui-visually-hidden" role="status">{active ? t("ui.loading") : ""}</span>;
}
