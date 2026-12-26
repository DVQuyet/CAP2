import { Link } from "react-router-dom";
import { MAX_GENERATION } from "../bookFilters";
import "./BookToolbar.css";

function GenerationField({ label, value, invalid, onChange }) {
  return (
    <label className="gb-field">
      <span>{label}</span>
      <input type="text" inputMode="numeric" maxLength={3} autoComplete="off" value={value}
        aria-invalid={invalid || undefined} aria-describedby={invalid ? "gb-range-error" : undefined}
        onChange={(event) => onChange(event.target.value)} />
    </label>
  );
}

// Thanh công cụ của Sổ gia phả: về cây, lọc nhánh, khoảng đời, chỉ người còn sống, tải PDF, in.
// filters: { rootId, livingOnly, generationFrom, generationTo } (hai ô đời là chữ đang gõ); range: kết quả parseGenerationRange.
export default function BookToolbar({ t, treePath, roots, filters, range, onFilter, pdf, canDownload }) {
  const rangeError = range.error ? t(`genealogyBook.rangeErrors.${range.error}`, { max: MAX_GENERATION }) : "";
  return (
    <div className="gb-toolbar" role="toolbar" aria-label={t("genealogyBook.toolbar")}>
      <Link className="gb-btn" to={treePath}>
        <span className="material-symbols-outlined" aria-hidden="true">arrow_back</span>
        {t("genealogyBook.backToTree")}
      </Link>
      <label className="gb-field">
        <span>{t("genealogyBook.branchFilter")}</span>
        <select value={filters.rootId} onChange={(event) => onFilter({ rootId: event.target.value })}>
          <option value="">{t("genealogyBook.allBranches")}</option>
          {roots.map((option) => (
            <option key={option.id} value={option.id}>
              {t("genealogyBook.optionLabel", { name: option.name, generation: option.generation })}
            </option>
          ))}
        </select>
      </label>
      <div className="gb-range" role="group" aria-label={t("genealogyBook.generationRange")}>
        <GenerationField label={t("genealogyBook.generationFrom")} value={filters.generationFrom} invalid={Boolean(rangeError)}
          onChange={(value) => onFilter({ generationFrom: value })} />
        <GenerationField label={t("genealogyBook.generationTo")} value={filters.generationTo} invalid={Boolean(rangeError)}
          onChange={(value) => onFilter({ generationTo: value })} />
      </div>
      <label className="gb-check">
        <input type="checkbox" checked={filters.livingOnly} onChange={(event) => onFilter({ livingOnly: event.target.checked })} />
        {t("genealogyBook.livingOnly")}
      </label>
      <button type="button" className="gb-btn gb-btn-primary" onClick={pdf.download} disabled={pdf.busy || !canDownload || Boolean(rangeError)}
        title={t("genealogyBook.pdfHint")}>
        <span className="material-symbols-outlined" aria-hidden="true">picture_as_pdf</span>
        {pdf.busy ? t("genealogyBook.pdfBusy") : t("genealogyBook.pdf")}
      </button>
      <button type="button" className="gb-btn" onClick={() => window.print()}>
        <span className="material-symbols-outlined" aria-hidden="true">print</span>
        {t("genealogyBook.print")}
      </button>
      {rangeError ? <p className="gb-error" id="gb-range-error" role="alert">{rangeError}</p> : null}
      {pdf.error ? <p className="gb-error" role="alert">{pdf.error}</p> : null}
    </div>
  );
}
