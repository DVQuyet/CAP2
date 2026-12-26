import { useMemo } from "react";
import { useLanguage } from "../../../../i18n/LanguageContext";
import { EXPORT_SCALES } from "../../model/export/canvasLimits.js";
import { ORIENTATION, PAPERS, isPaper } from "../../model/export/paper.js";
import { POSTER_NAME_PT } from "../../model/export/posterPlan.js";
import { EXPORT_SCOPES, exportStats, scopeNeedsPerson } from "../../model/export/scope.js";
import { TREE_EXPORT_FORMAT, TREE_EXPORT_MODE } from "../../utils/tree-editor/treeExportConfig";
import { lifeYears } from "../../utils/tree-editor/treeCardInfo.js";
import { fullName } from "../../utils/tree-editor/treePersonUtils";

const FORMATS = [TREE_EXPORT_FORMAT.PNG, TREE_EXPORT_FORMAT.PDF, TREE_EXPORT_FORMAT.SVG];
const POSTER_FORMATS = [TREE_EXPORT_FORMAT.PDF, TREE_EXPORT_FORMAT.PNG];
const SHEET_MODES = ["one", "many"];
const MODES = [TREE_EXPORT_MODE.DETAIL, TREE_EXPORT_MODE.OVERVIEW];
const PRINT_SCALE = EXPORT_SCALES[EXPORT_SCALES.length - 1];

function Segmented({ label, items, value, onChange, disabled }) {
  return (
    <div className="fte2-segmented fte2-segmented--block" role="group" aria-label={label}>
      {items.map((item) => (
        <button key={item.value} type="button" className={value === item.value ? "is-active" : ""} aria-pressed={value === item.value} onClick={() => onChange(item.value)} disabled={disabled}>
          {item.label}
        </button>
      ))}
    </div>
  );
}

function ScopeSection({ form, people, disabled }) {
  const { t } = useLanguage();
  const { options, update, scene, total } = form;
  const choices = useMemo(() => people
    .map((person) => ({
      id: Number(person.id),
      generation: Number(person.generation) || 1,
      label: [fullName(person, t("tree.card.fallbackName")), t("tree.card.generation", { count: Number(person.generation) || 1 }), lifeYears(person)].filter(Boolean).join(" · "),
    }))
    .sort((a, b) => a.generation - b.generation || a.label.localeCompare(b.label, "vi")), [people, t]);
  return (
    <section>
      <h4>{t("tree.export.scope")}</h4>
      <select className="fte-exportSelect" aria-label={t("tree.export.scope")} value={options.scope} onChange={(event) => update({ scope: event.target.value })} disabled={disabled}>
        {EXPORT_SCOPES.map((scope) => <option key={scope} value={scope}>{t(`tree.export.scopes.${scope}`)}</option>)}
      </select>
      {scopeNeedsPerson(options.scope) ? (
        <select className="fte-exportSelect" aria-label={t("tree.export.person")} value={options.personId ?? ""} onChange={(event) => update({ personId: Number(event.target.value) })} disabled={disabled}>
          {choices.map((choice) => <option key={choice.id} value={choice.id}>{choice.label}</option>)}
        </select>
      ) : null}
      <small className="fte-exportHint">{t("tree.export.peopleCount", { count: exportStats(scene.people).people, total })}</small>
    </section>
  );
}

function CheckRow({ label, checked, onChange, disabled }) {
  return (
    <label className="fte-checkRow">
      <input type="checkbox" checked={Boolean(checked)} onChange={(event) => onChange(event.target.checked)} disabled={disabled} />
      <span>{label}</span>
    </label>
  );
}

// Một tờ hay ghép nhiều tờ; chỉ hiện khi đã chọn khổ giấy.
function SheetChoice({ options, update, isPoster, disabled }) {
  const { t } = useLanguage();
  return (
    <>
      <Segmented label={t("tree.export.sheets")} value={options.sheets} onChange={(sheets) => update(sheets === "many" ? { sheets, format: TREE_EXPORT_FORMAT.PDF } : { sheets })} disabled={disabled}
        items={SHEET_MODES.map((value) => ({ value, label: t(`tree.export.sheetModes.${value}`) }))} />
      {isPoster ? (
        <>
          <small className="fte-exportHint">{t("tree.export.namePt")}</small>
          <Segmented label={t("tree.export.namePt")} value={options.namePt} onChange={(namePt) => update({ namePt })} disabled={disabled}
            items={POSTER_NAME_PT.map((value) => ({ value, label: `${value}pt` }))} />
        </>
      ) : (
        <CheckRow label={t("tree.export.fillPage")} checked={options.fillPage} onChange={(fillPage) => update({ fillPage })} disabled={disabled} />
      )}
    </>
  );
}

function PaperSection({ options, update, isPoster, disabled }) {
  const { t } = useLanguage();
  return (
    <section>
      <h4>{t("tree.export.layout")}</h4>
      <Segmented label={t("tree.export.paper")} value={options.paper} onChange={(paper) => update({ paper })} disabled={disabled}
        items={PAPERS.map((value) => ({ value, label: t(`tree.export.papers.${value}`) }))} />
      {isPaper(options.paper) ? (
        <>
          <Segmented label={t("tree.export.orientation")} value={options.orientation} onChange={(orientation) => update({ orientation })} disabled={disabled}
            items={Object.values(ORIENTATION).map((value) => ({ value, label: t(`tree.export.orientations.${value}`) }))} />
          <SheetChoice options={options} update={update} isPoster={isPoster} disabled={disabled} />
        </>
      ) : null}
    </section>
  );
}

function formatHint({ format, paper }, isPoster) {
  if (format === TREE_EXPORT_FORMAT.SVG) return "tree.export.svgHint";
  if (format === TREE_EXPORT_FORMAT.PDF) return isPaper(paper) ? "tree.export.pdfHint" : "tree.export.pdfFitHint";
  return isPoster ? "tree.export.zipHint" : "tree.export.pngHint";
}

function FormatSection({ options, update, isPoster, disabled }) {
  const { t } = useLanguage();
  const vector = options.format === TREE_EXPORT_FORMAT.SVG;
  return (
    <section>
      <h4>{t("tree.export.quality")}</h4>
      <Segmented label={t("tree.export.format")} value={options.format} onChange={(format) => update({ format })} disabled={disabled}
        items={(isPoster ? POSTER_FORMATS : FORMATS).map((value) => ({ value, label: value.toUpperCase() }))} />
      {vector ? null : (
        <Segmented label={t("tree.export.quality")} value={options.quality} onChange={(quality) => update({ quality })} disabled={disabled}
          items={EXPORT_SCALES.map((value) => ({ value, label: value === PRINT_SCALE ? t("tree.export.print") : `${value}x` }))} />
      )}
      <small className="fte-exportHint">{t(formatHint(options, isPoster))}</small>
    </section>
  );
}

// Chú thích của bản ghép nằm ở tờ hướng dẫn, khung trang trí không có nghĩa khi cắt ghép.
function ContentSection({ options, update, isPoster, disabled }) {
  const { t } = useLanguage();
  const overview = options.mode === TREE_EXPORT_MODE.OVERVIEW;
  const checks = [
    { key: "includeTitle", label: t("tree.export.includeTitle") },
    { key: "includeFooter", label: t("tree.export.includeFooter"), disabled: isPoster },
    { key: "includeAvatars", label: t("tree.export.avatars"), disabled: overview },
    { key: "includeFrame", label: t("tree.export.frame"), disabled: isPoster },
    { key: "includeBackground", label: t("tree.export.background") },
  ];
  return (
    <section>
      <h4>{t("tree.export.options")}</h4>
      <Segmented label={t("tree.export.mode")} value={options.mode} onChange={(mode) => update({ mode })} disabled={disabled}
        items={MODES.map((value) => ({ value, label: t(`tree.toolbar.${value}`) }))} />
      {checks.map((item) => (
        <CheckRow key={item.key} label={item.label} checked={options[item.key] && !item.disabled} onChange={(checked) => update({ [item.key]: checked })} disabled={disabled || item.disabled} />
      ))}
    </section>
  );
}

export default function TreeExportOptions({ form, people, disabled }) {
  const { options, update, isPoster } = form;
  return (
    <>
      <ScopeSection form={form} people={people} disabled={disabled} />
      <PaperSection options={options} update={update} isPoster={isPoster} disabled={disabled} />
      <FormatSection options={options} update={update} isPoster={isPoster} disabled={disabled} />
      <ContentSection options={options} update={update} isPoster={isPoster} disabled={disabled} />
    </>
  );
}
