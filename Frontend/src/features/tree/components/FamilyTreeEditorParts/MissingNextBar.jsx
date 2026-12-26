import { useEffect, useRef } from "react";
import { useLanguage } from "../../../../i18n/LanguageContext";
import { fullName } from "../../utils/tree-editor/treePersonUtils.js";
import "./MissingInfo.css";

// Thanh nhỏ trên cây sau khi đóng form của một người chọn từ "Hồ sơ cần bổ sung": sang người tiếp theo hoặc về danh sách.
export function MissingNextBar({ missing }) {
  return missing.barVisible ? <NextBar missing={missing} /> : null;
}

function NextBar({ missing }) {
  const { t } = useLanguage();
  const { next, rows, goNext, reopenList, endSession } = missing;
  const barRef = useRef(null);
  // Form vừa đóng làm mất focus: đưa vào nút đầu của thanh. Focus đang ở chỗ khác thì để yên.
  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (!document.activeElement || document.activeElement === document.body) barRef.current?.querySelector("button")?.focus();
    }, 60);
    return () => window.clearTimeout(timer);
  }, []);
  const status = next ? t("tree.missing.left", { count: rows.length }) : t(rows.length ? "tree.missing.noOther" : "tree.missing.filterDone");
  return (
    <div className="fmi-next" role="region" aria-label={t("tree.missing.title")} ref={barRef}>
      <span role="status">{status}</span>
      {next ? (
        <button type="button" className="is-main" onClick={goNext}>
          <span className="fmi-nextName">{t("tree.missing.next", { name: fullName(next.person, t("tree.card.fallbackName")) })}</span>
          <span className="material-symbols-outlined" aria-hidden="true">arrow_forward</span>
        </button>
      ) : null}
      <button type="button" onClick={reopenList} aria-label={t("tree.missing.backToList")} title={t("tree.missing.backToList")}>
        <span className="material-symbols-outlined" aria-hidden="true">list</span>
      </button>
      <button type="button" onClick={endSession} aria-label={t("tree.missing.stop")} title={t("tree.missing.stop")}>
        <span className="material-symbols-outlined" aria-hidden="true">close</span>
      </button>
    </div>
  );
}
