import { useLanguage } from "../../../../i18n/LanguageContext";
import { fullName } from "../../utils/tree-editor/treePersonUtils";

// Hộp thoại "Chọn thao tác" khi bấm một người trong thẻ đôi: thêm vợ/chồng, thêm con hoặc xem thông tin.
export default function PersonActionDialog({ person, canEditAll, onClose, onCreate, onOpenEditor }) {
  const { t } = useLanguage();
  return (
    <div className="fte-modalOverlay" role="presentation" onMouseDown={() => onClose()}>
      <div
        className="fte-modal fte-personActionModal"
        role="dialog"
        aria-modal="true"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="fte-modalHeader">
          <div>
            <span>{t("tree.coupleChoices.pickAction")}</span>
            <h3>{fullName(person, t("tree.card.fallbackName"))}</h3>
          </div>
          <button type="button" className="fte-iconButton" onClick={() => onClose()} title={t("common.close")} aria-label={t("common.close")}>
            <span className="material-symbols-outlined">close</span>
          </button>
        </div>

        <div className="fte-personActionChoices">
          <button type="button" className="fte-personActionChoice" disabled={!canEditAll} onClick={() => onCreate(person, "spouse")}>
            <span className="material-symbols-outlined">favorite</span>
            <strong>{t("tree.coupleChoices.addSpouse")}</strong>
            <small>{t("tree.coupleChoices.addSpouseHint")}</small>
          </button>
          <button type="button" className="fte-personActionChoice" disabled={!canEditAll} onClick={() => onCreate(person, "child")}>
            <span className="material-symbols-outlined">person_add</span>
            <strong>{t("tree.coupleChoices.addChild")}</strong>
            <small>{t("tree.coupleChoices.addChildHint")}</small>
          </button>
          <button type="button" className="fte-personActionChoice" onClick={() => onOpenEditor(person)}>
            <span className="material-symbols-outlined">badge</span>
            <strong>{t("tree.coupleChoices.info")}</strong>
            <small>{t("tree.coupleChoices.infoHint")}</small>
          </button>
        </div>
      </div>
    </div>
  );
}
