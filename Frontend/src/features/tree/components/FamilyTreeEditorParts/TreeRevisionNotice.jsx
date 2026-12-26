import { useLanguage } from "../../../../i18n/LanguageContext";
import "./TreeRevisionNotice.css";

// Dòng báo nhỏ khi người khác vừa sửa cây mà mình đang làm dở: không tự tải lại, để người dùng chọn lúc.
export default function TreeRevisionNotice({ onReload }) {
  const { t } = useLanguage();
  return (
    <div className="fte-pathBanner fte-revisionNotice" role="status">
      <span className="material-symbols-outlined" aria-hidden="true">sync</span>
      <span>{t("tree.revision.changedByOthers")}</span>
      <button type="button" onClick={onReload}>{t("common.reload")}</button>
    </div>
  );
}
