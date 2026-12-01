import { useLanguage } from "../../../../i18n/LanguageContext";

export default function TreeCanvasTitle({ text, label, mobile, editable, dragging, dragHandlers, onUpdate, onResize, onReset }) {
  const { t } = useLanguage();
  return (
    <div
      className={`fte-canvasTitle ${editable ? "is-editable" : ""} ${dragging ? "is-dragging" : ""}`}
      style={{
        left: mobile ? 28 : label.x,
        top: mobile ? 72 : label.y,
        right: mobile ? 28 : undefined,
        overflowWrap: mobile ? "anywhere" : undefined,
        cursor: mobile ? "default" : undefined,
        color: label.color,
        "--tree-title-size": `${mobile ? label.fontSize / 2 : label.fontSize}px`,
      }}
      title={editable && !mobile ? t("tree.titleTools.dragHint") : undefined}
      {...dragHandlers}
    >
      <span>{t("tree.title")}</span>
      <strong>{text}</strong>
      {editable ? (
        <div className="fte-canvasTitleTools" onPointerDown={(event) => event.stopPropagation()}>
          <label className="fte-canvasTitleColor" title={t("tree.titleTools.color")}>
            <span className="material-symbols-outlined">palette</span>
            <input
              type="color"
              value={label.inputColor}
              onChange={(event) => onUpdate({ color: event.target.value })}
              aria-label={t("tree.titleTools.colorAria")}
            />
          </label>
          <button type="button" onClick={() => onResize(-4)} title={t("tree.titleTools.smaller")} aria-label={t("tree.titleTools.smaller")}>
            <span className="material-symbols-outlined">text_decrease</span>
          </button>
          <button type="button" onClick={() => onResize(4)} title={t("tree.titleTools.larger")} aria-label={t("tree.titleTools.larger")}>
            <span className="material-symbols-outlined">text_increase</span>
          </button>
          <button type="button" onClick={onReset} title={t("tree.titleTools.reset")} aria-label={t("tree.titleTools.reset")}>
            <span className="material-symbols-outlined">restart_alt</span>
          </button>
        </div>
      ) : null}
    </div>
  );
}
