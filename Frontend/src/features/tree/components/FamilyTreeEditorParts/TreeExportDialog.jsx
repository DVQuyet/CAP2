import { useRef, useState } from "react";
import { useLanguage } from "../../../../i18n/LanguageContext";
import { friendlyErrorMessage } from "../../../../shared/utils/friendlyError";
import TreeStyleControls from "../TreeToolbarParts/TreeStyleControls";
import { useDialogFocus } from "../../hooks/useDialogFocus.js";
import { useTreeExportForm } from "../../hooks/useTreeExportForm.js";
import TreeExportOptions from "./TreeExportOptions.jsx";
import TreeExportPreview from "./TreeExportPreview.jsx";
import "./TreeExportDialog.css";

function ExportProgress({ progress }) {
  const { t } = useLanguage();
  const percent = Math.round(progress.ratio * 100);
  return (
    <div className="fte-exportProgress" role="progressbar" aria-label={t("tree.export.exporting")} aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent}>
      <span style={{ width: `${percent}%` }} />
      <small>{t(`tree.export.steps.${progress.step}`)}</small>
    </div>
  );
}

// Hộp thoại xuất ảnh. `exporting` lấy từ useTreeExport; lỗi hiện ngay trong hộp thoại.
export default function TreeExportDialog({ exporting, treeStyle, onTreeStyleChange }) {
  const { t } = useLanguage();
  const form = useTreeExportForm({ exporting, treeStyle, t });
  const [progress, setProgress] = useState(null);
  const [error, setError] = useState("");
  const busy = Boolean(progress);
  const dialogRef = useRef(null);
  const close = () => { if (!busy) exporting.setExportDialogOpen(false); };
  const onDialogKeyDown = useDialogFocus(dialogRef, close);

  const submit = async () => {
    setError("");
    setProgress({ step: "fonts", ratio: 0.02 });
    try {
      await exporting.handleExport(form, (step, ratio) => setProgress({ step, ratio }));
      exporting.setExportDialogOpen(false);
    } catch (err) {
      setError(err?.exportCode ? t(`tree.export.errors.${err.exportCode}`) : friendlyErrorMessage(err, t));
      setProgress(null);
    }
  };

  return (
    <div className="fte-modalOverlay" role="presentation" onMouseDown={close}>
      <div ref={dialogRef} tabIndex={-1} className="fte-modal fte-exportModal fte-exportDialog" role="dialog" aria-modal="true" aria-labelledby="fte-export-title" aria-busy={busy} onKeyDown={onDialogKeyDown} onMouseDown={(event) => event.stopPropagation()}>
        <div className="fte-modalHeader">
          <h3 id="fte-export-title">{t("tree.export.title")}</h3>
          <button type="button" className="fte-iconButton" onClick={close} disabled={busy} title={t("common.close")} aria-label={t("common.close")}>
            <span className="material-symbols-outlined" aria-hidden="true">close</span>
          </button>
        </div>

        <div className="fte-exportGrid">
          <TreeExportPreview form={form} disabled={busy} />
          <TreeExportOptions form={form} people={exporting.people} disabled={busy} />
          <details className="fte-exportAppearance" data-tree-theme={treeStyle?.theme}>
            <summary>{t("tree.export.appearance")}</summary>
            <fieldset disabled={busy}>
              <TreeStyleControls treeStyle={treeStyle} onChange={onTreeStyleChange} />
            </fieldset>
          </details>
        </div>

        {busy ? <ExportProgress progress={progress} /> : null}
        {error ? <p className="fte-exportError" role="alert">{error}</p> : null}

        <div className="fte-modalFooter">
          <button type="button" className="fte-ghostButton" onClick={close} disabled={busy}>
            {t("common.cancel")}
          </button>
          <button type="button" className="fte-primaryButton" onClick={submit} disabled={busy || !form.scene.nodes.length}>
            <span className="material-symbols-outlined" aria-hidden="true">{busy ? "progress_activity" : "download"}</span>
            {busy ? t("tree.export.exporting") : t("tree.export.submit")}
          </button>
        </div>
      </div>
    </div>
  );
}
