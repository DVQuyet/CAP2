import { useRef } from "react";
import { useLanguage } from "../../../../i18n/LanguageContext";
import { useDialogFocus } from "../../hooks/useDialogFocus.js";
import { fullName } from "../../utils/tree-editor/treePersonUtils";

// Hộp thoại "Chọn thao tác" khi bấm một người trong thẻ đôi: thêm vợ/chồng, thêm con, xem thông tin hoặc xuất ảnh nhánh.
// Esc đóng, focus vào hộp thoại khi mở và trả về chỗ cũ khi đóng.
export default function PersonActionDialog({ person, canEditAll, onClose, onCreate, onOpenEditor, onExportBranch }) {
  const { t } = useLanguage();
  const dialogRef = useRef(null);
  const onKeyDown = useDialogFocus(dialogRef, onClose);
  return (
    <div className="fte-modalOverlay" role="presentation" onMouseDown={() => onClose()}>
      <div
        ref={dialogRef} tabIndex={-1} className="fte-modal fte-personActionModal"
        role="dialog" aria-modal="true" aria-labelledby="fte-person-action-eyebrow fte-person-action-title" onKeyDown={onKeyDown}
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="fte-modalHeader">
          <div>
            <span id="fte-person-action-eyebrow">{t("tree.coupleChoices.pickAction")}</span>
            <h3 id="fte-person-action-title">{fullName(person, t("tree.card.fallbackName"))}</h3>
          </div>
          <button type="button" className="fte-iconButton" onClick={() => onClose()} title={t("common.close")} aria-label={t("common.close")}>
            <span className="material-symbols-outlined" aria-hidden="true">close</span>
          </button>
        </div>

        <div className="fte-personActionChoices">
          <button type="button" className="fte-personActionChoice" disabled={!canEditAll} onClick={() => onCreate(person, "spouse")}>
            <span className="material-symbols-outlined" aria-hidden="true">favorite</span>
            <strong>{t("tree.coupleChoices.addSpouse")}</strong>
            <small>{t("tree.coupleChoices.addSpouseHint")}</small>
          </button>
          <button type="button" className="fte-personActionChoice" disabled={!canEditAll} onClick={() => onCreate(person, "child")}>
            <span className="material-symbols-outlined" aria-hidden="true">person_add</span>
            <strong>{t("tree.coupleChoices.addChild")}</strong>
            <small>{t("tree.coupleChoices.addChildHint")}</small>
          </button>
          <button type="button" className="fte-personActionChoice" onClick={() => onOpenEditor(person)}>
            <span className="material-symbols-outlined" aria-hidden="true">badge</span>
            <strong>{t("tree.coupleChoices.info")}</strong>
            <small>{t("tree.coupleChoices.infoHint")}</small>
          </button>
          <button type="button" className="fte-personActionChoice" onClick={() => { onClose(); onExportBranch(person.id); }}>
            <span className="material-symbols-outlined" aria-hidden="true">download</span>
            <strong>{t("tree.export.branchAction")}</strong>
            <small>{t("tree.coupleChoices.exportBranchHint")}</small>
          </button>
        </div>
      </div>
    </div>
  );
}
