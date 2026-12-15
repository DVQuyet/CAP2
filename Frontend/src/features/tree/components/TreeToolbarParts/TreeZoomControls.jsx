import { useSyncExternalStore } from "react";
import { useLanguage } from "../../../../i18n/LanguageContext";
import { isScaleAtBound } from "../../model/touchDrag.js";

function ZoomValue({ scaleStore }) {
  const scale = useSyncExternalStore(scaleStore.subscribe, scaleStore.get);
  return <span className="fte2-zoomValue">{Math.round(scale * 100)}%</span>;
}

// Cụm nút zoom nổi ở góc dưới phải vùng vẽ (dùng cho cả máy tính và điện thoại).
export default function TreeZoomControls({ scaleStore, minScale = 0.12, maxScale = 2.6, onZoomIn, onZoomOut, onFit, onGoToMe, onGoToFounder, onToggleFullscreen, fullscreen, compact = false }) {
  const { t } = useLanguage();
  const atMin = useSyncExternalStore(scaleStore.subscribe, () => isScaleAtBound(scaleStore.get(), minScale, maxScale).atMin);
  const atMax = useSyncExternalStore(scaleStore.subscribe, () => isScaleAtBound(scaleStore.get(), minScale, maxScale).atMax);

  return (
    <div className={`fte2-zoom ${compact ? "is-compact" : ""}`} role="group" aria-label={t("tree.toolbar.fitScreen")}>
      <button type="button" onClick={onZoomIn} disabled={atMax} title={t("tree.toolbar.zoomIn")} aria-label={t("tree.toolbar.zoomIn")}>
        <span className="material-symbols-outlined" aria-hidden="true">add</span>
      </button>
      {compact ? null : <ZoomValue scaleStore={scaleStore} />}
      <button type="button" onClick={onZoomOut} disabled={atMin} title={t("tree.toolbar.zoomOut")} aria-label={t("tree.toolbar.zoomOut")}>
        <span className="material-symbols-outlined" aria-hidden="true">remove</span>
      </button>
      <span className="fte2-zoomDivider" aria-hidden="true" />
      {onGoToMe ? (
        <button type="button" onClick={onGoToMe} title={t("tree.toolbar.findMe")} aria-label={t("tree.toolbar.findMe")}>
          <span className="material-symbols-outlined" aria-hidden="true">my_location</span>
        </button>
      ) : null}
      {onGoToFounder ? (
        <button type="button" onClick={onGoToFounder} title={t("tree.toolbar.goToFounder")} aria-label={t("tree.toolbar.goToFounder")}>
          <span className="material-symbols-outlined" aria-hidden="true">family_history</span>
        </button>
      ) : null}
      <button type="button" onClick={onFit} title={t("tree.toolbar.fitScreen")} aria-label={t("tree.toolbar.fitScreen")}>
        <span className="material-symbols-outlined" aria-hidden="true">fit_screen</span>
      </button>
      {onToggleFullscreen ? (
        <button type="button" onClick={onToggleFullscreen} className={fullscreen ? "is-active" : ""} title={fullscreen ? t("tree.toolbar.exitFullscreen") : t("tree.toolbar.fullscreen")} aria-label={fullscreen ? t("tree.toolbar.exitFullscreen") : t("tree.toolbar.fullscreen")}>
          <span className="material-symbols-outlined" aria-hidden="true">{fullscreen ? "close_fullscreen" : "open_in_full"}</span>
        </button>
      ) : null}
    </div>
  );
}
