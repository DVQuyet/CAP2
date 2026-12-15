import { useTranslation } from "react-i18next";
import useSlowLoading from "../../../shared/hooks/useSlowLoading";
import "./TreeCanvasState.css";

// Trạng thái đang tải của vùng vẽ cây: khung giả lập sơ đồ theo chủ đề --t-* và nhắc khởi động chậm.
export function TreeLoadingState({ label }) {
  const { t } = useTranslation();
  const slow = useSlowLoading(true);
  const text = label || t("tree.messages.loading");

  return (
    <div className="fte2-canvasState" role="status" aria-busy="true" aria-live="polite">
      <div className="fte2-loadingTree" aria-hidden="true">
        <div className="fte2-loadingCard is-root">
          <span className="fte2-loadingBar is-wide" />
          <span className="fte2-loadingBar is-short" />
        </div>
        <span className="fte2-loadingStem" />
        <div className="fte2-loadingChildren">
          <div className="fte2-loadingCard">
            <span className="fte2-loadingBar is-wide" />
            <span className="fte2-loadingBar is-short" />
          </div>
          <div className="fte2-loadingCard">
            <span className="fte2-loadingBar is-wide" />
            <span className="fte2-loadingBar is-short" />
          </div>
        </div>
      </div>
      <p className="fte2-stateTitle">{text}</p>
      {slow ? <p className="fte2-stateHint">{t("common.states.coldStart")}</p> : null}
    </div>
  );
}

// Trạng thái trống khi cây chưa có thành viên nào: hướng dẫn rõ và nút hành động chính.
export function TreeEmptyState({ canEditAll = false, onAddFirst, onReload }) {
  const { t } = useTranslation();

  return (
    <div className="fte2-canvasState" role="status" aria-live="polite">
      <div className="fte2-emptyCard">
        <span className="fte2-emptyEmblem" aria-hidden="true">
          <span className="material-symbols-outlined">account_tree</span>
        </span>
        <h3 className="fte2-stateTitle">{t("tree.empty.title")}</h3>
        <p className="fte2-stateHint">{t(canEditAll ? "tree.empty.managerBody" : "tree.empty.memberBody")}</p>
        {canEditAll && onAddFirst ? (
          <button type="button" className="ui-btn ui-btn--primary" onClick={onAddFirst}>
            <span className="material-symbols-outlined" aria-hidden="true">person_add</span>
            <span>{t("tree.empty.addFirstPerson")}</span>
          </button>
        ) : onReload ? (
          <button type="button" className="ui-btn ui-btn--secondary" onClick={onReload}>
            <span className="material-symbols-outlined" aria-hidden="true">refresh</span>
            <span>{t("common.reload")}</span>
          </button>
        ) : null}
      </div>
    </div>
  );
}
