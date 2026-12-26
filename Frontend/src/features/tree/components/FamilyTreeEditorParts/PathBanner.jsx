import { useLanguage } from "../../../../i18n/LanguageContext";
import { fullName } from "../../utils/tree-editor/treePersonUtils.js";
import "./PathBanner.css";

// Dải báo đang tô sáng đường quan hệ. tour có giá trị khi đường dài không vừa khung: hiện nút đi tới từng người.
export default function PathBanner({ count, tour, personById, onStep, onClear }) {
  const { t } = useLanguage();
  const total = tour?.ids.length || 0;
  const person = tour ? personById.get(Number(tour.ids[tour.index])) : null;
  return (
    <div className={`fte-pathBanner ${tour ? "is-tour" : ""}`} role="status">
      <span className="material-symbols-outlined" aria-hidden="true">route</span>
      {tour ? (
        <span className="fte-pathStep">
          <button type="button" onClick={() => onStep(-1)} disabled={tour.index === 0} aria-label={t("tree.pathHighlight.previous")} title={t("tree.pathHighlight.previous")}>
            <span className="material-symbols-outlined" aria-hidden="true">chevron_left</span>
          </button>
          <span className="fte-pathStepName">{fullName(person, `#${tour.ids[tour.index]}`)}</span>
          <span>{t("tree.pathHighlight.step", { index: tour.index + 1, total })}</span>
          <button type="button" onClick={() => onStep(1)} disabled={tour.index === total - 1} aria-label={t("tree.pathHighlight.next")} title={t("tree.pathHighlight.next")}>
            <span className="material-symbols-outlined" aria-hidden="true">chevron_right</span>
          </button>
        </span>
      ) : <span>{t("tree.pathHighlight.banner", { count })}</span>}
      <button type="button" onClick={onClear}>{t("tree.pathHighlight.clear")}</button>
    </div>
  );
}
