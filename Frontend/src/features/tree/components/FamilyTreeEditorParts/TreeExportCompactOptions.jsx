import { useMemo } from "react";
import { useLanguage } from "../../../../i18n/LanguageContext";
import { EXPORT_SCALES } from "../../model/export/canvasLimits.js";
import { splitGenerations } from "../../model/export/foldPlan.js";
import { LIST_NAME_PT } from "../../model/export/listPlan.js";
import { ORIENTATION, PAPER, PAPERS } from "../../model/export/paper.js";
import { POSTER_NAME_PT } from "../../model/export/posterPlan.js";
import { PRINT_LAYOUT, PRINT_LAYOUTS } from "../../model/export/printSheets.js";
import { TREE_EXPORT_FORMAT } from "../../utils/tree-editor/treeExportConfig";
import { CheckRow, Segmented } from "./TreeExportControls.jsx";

const SHEETS = PAPERS.filter((paper) => paper !== PAPER.FIT);
const FORMATS = [TREE_EXPORT_FORMAT.PDF, TREE_EXPORT_FORMAT.PNG];
const CHECKS = ["includeTitle", "includeFooter", "includeBackground"];
const CHECK_LABELS = { includeTitle: "includeTitle", includeFooter: "includeFooter", includeBackground: "background" };

export function PrintLayoutSection({ form, disabled }) {
  const { t } = useLanguage();
  const { options, update } = form;
  return (
    <section className="fte-exportLayout">
      <h4>{t("tree.export.printLayout")}</h4>
      <Segmented label={t("tree.export.printLayout")} value={options.layout} onChange={(layout) => update({ layout })} disabled={disabled}
        items={PRINT_LAYOUTS.map((value) => ({ value, label: t(`tree.export.printLayouts.${value}`) }))} />
      <small className="fte-exportHint">{t(`tree.export.printLayoutHints.${options.layout}`)}</small>
    </section>
  );
}

function SplitChoice({ form, disabled }) {
  const { t } = useLanguage();
  const { options, update, printTree } = form;
  const generations = useMemo(() => splitGenerations(printTree), [printTree]);
  return (
    <select className="fte-exportSelect" aria-label={t("tree.export.splitFrom")} value={options.splitGeneration ?? ""} onChange={(event) => update({ splitGeneration: Number(event.target.value) || null })} disabled={disabled}>
      <option value="">{t("tree.export.splitAuto")}</option>
      {generations.map((count) => <option key={count} value={count}>{t("tree.export.splitGeneration", { count })}</option>)}
    </select>
  );
}

// Lựa chọn của hai bố cục in gọn: khổ giấy, cỡ chữ, định dạng. Không có ảnh đại diện, khung và kiểu "một tờ/nhiều tờ".
export default function TreeExportCompactOptions({ form, disabled }) {
  const { t } = useLanguage();
  const { options, update } = form;
  const list = options.layout === PRINT_LAYOUT.LIST;
  const sizeKey = list ? "listPt" : "namePt";
  return (
    <>
      <section>
        <h4>{t("tree.export.paper")}</h4>
        <Segmented label={t("tree.export.paper")} value={options.paper} onChange={(paper) => update({ paper })} disabled={disabled}
          items={SHEETS.map((value) => ({ value, label: t(`tree.export.papers.${value}`) }))} />
        <Segmented label={t("tree.export.orientation")} value={options.orientation} onChange={(orientation) => update({ orientation })} disabled={disabled}
          items={Object.values(ORIENTATION).map((value) => ({ value, label: t(`tree.export.orientations.${value}`) }))} />
        <small className="fte-exportHint">{t(list ? "tree.export.textPt" : "tree.export.namePt")}</small>
        <Segmented label={t(list ? "tree.export.textPt" : "tree.export.namePt")} value={options[sizeKey]} onChange={(value) => update({ [sizeKey]: value })} disabled={disabled}
          items={(list ? LIST_NAME_PT : POSTER_NAME_PT).map((value) => ({ value, label: `${value}pt` }))} />
        {list ? null : <SplitChoice form={form} disabled={disabled} />}
      </section>
      <section>
        <h4>{t("tree.export.format")}</h4>
        <Segmented label={t("tree.export.format")} value={options.format} onChange={(format) => update({ format })} disabled={disabled}
          items={FORMATS.map((value) => ({ value, label: value.toUpperCase() }))} />
        {options.format === TREE_EXPORT_FORMAT.PNG ? (
          <Segmented label={t("tree.export.quality")} value={options.quality} onChange={(quality) => update({ quality })} disabled={disabled}
            items={EXPORT_SCALES.map((value) => ({ value, label: `${value}x` }))} />
        ) : null}
        <small className="fte-exportHint">{t(options.format === TREE_EXPORT_FORMAT.PNG ? "tree.export.zipHint" : "tree.export.compactPdfHint")}</small>
      </section>
      <section>
        <h4>{t("tree.export.options")}</h4>
        {CHECKS.map((key) => (
          <CheckRow key={key} label={t(`tree.export.${CHECK_LABELS[key]}`)} checked={options[key]} onChange={(checked) => update({ [key]: checked })} disabled={disabled} />
        ))}
      </section>
    </>
  );
}
