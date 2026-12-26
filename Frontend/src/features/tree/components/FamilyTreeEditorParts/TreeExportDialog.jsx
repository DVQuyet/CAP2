import { useEffect, useRef, useState } from "react";
import { useLanguage } from "../../../../i18n/LanguageContext";
import { friendlyErrorMessage } from "../../../../shared/utils/friendlyError";
import TreeStyleControls from "../TreeToolbarParts/TreeStyleControls";
import { useDialogFocus } from "../../hooks/useDialogFocus.js";
import { useTreeExportForm } from "../../hooks/useTreeExportForm.js";
import { PrintLayoutSection } from "./TreeExportCompactOptions.jsx";
import TreeExportCompactPreview from "./TreeExportCompactPreview.jsx";
import TreeExportOptions from "./TreeExportOptions.jsx";
import TreeExportPosterPreview from "./TreeExportPosterPreview.jsx";
import TreeExportPreview from "./TreeExportPreview.jsx";
import "./TreeExportDialog.css";

function ExportProgress({ progress }) {
  const { t } = useLanguage();
  const percent = Math.round(progress.ratio * 100);
  return (
    <div className="fte-exportProgress" role="progressbar" aria-label={t("tree.export.exporting")} aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent}>
      <span style={{ width: `${percent}%` }} />
      <small>{t(`tree.export.steps.${progress.step}`, progress.detail)}</small>
    </div>
  );
}

function ExportPreview({ form, disabled }) {
  if (form.isCompact) return <TreeExportCompactPreview form={form} />;
  return form.isPoster ? <TreeExportPosterPreview form={form} disabled={disabled} /> : <TreeExportPreview form={form} disabled={disabled} />;
}

// Hộp thoại xuất ảnh. `exporting` lấy từ useTreeExport; lỗi hiện ngay trong hộp thoại.
export default function TreeExportDialog({ exporting, treeStyle, onTreeStyleChange }) {
  const { t } = useLanguage();
  const form = useTreeExportForm({ exporting, treeStyle, t });
  const [progress, setProgress] = useState(null);
  const [error, setError] = useState("");
  const [cancelled, setCancelled] = useState(false);
  const busy = Boolean(progress);
  const dialogRef = useRef(null);
  // Lượt xuất đang chạy. Dùng ref vì hai cú bấm liền nhau có thể tới trước khi nút kịp tắt.
  const runRef = useRef(null);
  // Đóng lúc nào cũng được: đang xuất thì hủy lượt đó.
  const close = () => {
    runRef.current?.abort();
    exporting.setExportDialogOpen(false);
  };
  const onDialogKeyDown = useDialogFocus(dialogRef, close);

  // Rời trang cây giữa chừng thì dừng luôn, không để tệp bất ngờ tải xuống ở trang khác.
  useEffect(() => () => runRef.current?.abort(), []);

  const submit = async () => {
    if (runRef.current) return;
    const run = new AbortController();
    runRef.current = run;
    setError("");
    setCancelled(false);
    setProgress({ step: "fonts", ratio: 0.02 });
    // Lượt đã hủy có thể còn chạy nốt một bước: không để nó bật lại thanh tiến độ.
    const onProgress = (step, ratio, detail) => { if (!run.signal.aborted) setProgress({ step, ratio, detail }); };
    try {
      await exporting.handleExport(form, { signal: run.signal, onProgress });
      exporting.setExportDialogOpen(false);
    } catch (err) {
      if (run.signal.aborted) setCancelled(true);
      else setError(err?.exportCode ? t(`tree.export.errors.${err.exportCode}`) : friendlyErrorMessage(err, t));
      setProgress(null);
    } finally {
      runRef.current = null;
    }
  };

  return (
    <div className="fte-modalOverlay" role="presentation" onMouseDown={busy ? undefined : close}>
      <div ref={dialogRef} tabIndex={-1} className="fte-modal fte-exportModal fte-exportDialog" role="dialog" aria-modal="true" aria-labelledby="fte-export-title" aria-busy={busy} onKeyDown={onDialogKeyDown} onMouseDown={(event) => event.stopPropagation()}>
        <div className="fte-modalHeader">
          <h3 id="fte-export-title">{t("tree.export.title")}</h3>
          <button type="button" className="fte-iconButton" onClick={close} title={t("common.close")} aria-label={t("common.close")}>
            <span className="material-symbols-outlined" aria-hidden="true">close</span>
          </button>
        </div>

        <div className="fte-exportGrid">
          <PrintLayoutSection form={form} disabled={busy} />
          <ExportPreview form={form} disabled={busy} />
          <TreeExportOptions form={form} people={exporting.people} disabled={busy} />
          <details className="fte-exportAppearance" data-tree-theme={treeStyle?.theme}>
            <summary>{t("tree.export.appearance")}</summary>
            <fieldset disabled={busy}>
              <TreeStyleControls treeStyle={treeStyle} onChange={onTreeStyleChange} />
            </fieldset>
          </details>
        </div>

        {busy ? <ExportProgress progress={progress} /> : null}
        {cancelled ? <p className="fte-exportHint" role="status">{t("tree.export.cancelled")}</p> : null}
        {error ? <p className="fte-exportError" role="alert">{error}</p> : null}

        <div className="fte-modalFooter">
          <button type="button" className="fte-ghostButton" onClick={busy ? () => runRef.current?.abort() : close}>
            {t(busy ? "tree.export.cancelExport" : "common.cancel")}
          </button>
          <button type="button" className="fte-primaryButton" onClick={submit} disabled={busy || !form.canExport}>
            <span className="material-symbols-outlined" aria-hidden="true">{busy ? "progress_activity" : "download"}</span>
            {busy ? t("tree.export.exporting") : t("tree.export.submit")}
          </button>
        </div>
      </div>
    </div>
  );
}
