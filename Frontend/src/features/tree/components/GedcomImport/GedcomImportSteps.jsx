import { useId } from "react";
import { useTranslation } from "react-i18next";
import { Badge, Field, Input } from "../../../../shared/components/ui";
import { fileIssue } from "../../model/gedcomImport.js";

const steps = ["choose", "preview", "resolve", "confirm", "result"];
const warningPrefixes = {
  APPROXIMATE_DATE: "Ngày trong tệp: ",
  UNREPRESENTABLE_DATE: "Ngày trong tệp: ",
  MISSING_NAME: "Thiếu tên ở bản ghi ",
  FREE_NAME: "Giữ thứ tự tên tự do ở ",
  LONG_NAME: "Tên vượt giới hạn ở ",
  ALTERNATE_NAME: "Có tên bổ sung ở ",
  REVIEW_DUPLICATES: "Nhóm tên lớn, cần rà soát thêm ứng viên cho ",
  UNSUPPORTED_TAG: "Bỏ qua nhãn ",
  REPEATED_PARENT: "Vai trò phụ huynh lặp trong ",
  INVALID_PERSON_REF: "Không tìm thấy người ",
  FAMILY_MISMATCH: "Liên kết không khớp gia đình của ",
};

export function GedcomStepper({ step, headingRef }) {
  const { t } = useTranslation(undefined, { keyPrefix: "tree.gedcomImport" });
  return (
    <>
      <ol className="gedcom-stepper" aria-label={t("stepsLabel")}>
        {steps.map((name, index) => (
          <li key={name} aria-current={step === index + 1 ? "step" : undefined}>{t(name)}</li>
        ))}
      </ol>
      <h3 className="gedcom-heading" tabIndex={-1} ref={headingRef}>
        {t("stepLabel", { step, name: t(steps[step - 1]) })}
      </h3>
    </>
  );
}

export function GedcomFileStep({ file, busy, selectFile, inputRef }) {
  const { t, i18n } = useTranslation(undefined, { keyPrefix: "tree.gedcomImport" });
  const validation = fileIssue(file);
  const size = file && new Intl.NumberFormat(i18n.resolvedLanguage, { maximumFractionDigits: 1 }).format(file.size / 1024);
  return (
    <>
      <Field label={t("file")} hint={t("fileHint")} error={validation ? t(`errors.${validation}`) : undefined}>
        <span className="gedcom-filePick">
          <span className="gedcom-filePickButton" aria-hidden="true">{t("choose")}</span>
          <span className="gedcom-filePickName" aria-hidden="true">{file?.name || t("noFile")}</span>
          <Input ref={inputRef} type="file" accept=".ged" disabled={busy} onChange={(event) => selectFile(event.target.files[0] || null)} />
        </span>
      </Field>
      {file && <p>{t("fileDetails", { name: file.name, size })}</p>}
    </>
  );
}

function Metrics({ values }) {
  const { t, i18n } = useTranslation(undefined, { keyPrefix: "tree.gedcomImport" });
  const numbers = new Intl.NumberFormat(i18n.resolvedLanguage);
  return (
    <dl className="gedcom-metrics">
      {Object.entries(values).map(([key, value]) => (
        <div key={key}><dt>{t(key)}</dt><dd>{numbers.format(value)}</dd></div>
      ))}
    </dl>
  );
}

function Warnings({ warnings = [] }) {
  const { t } = useTranslation(undefined, { keyPrefix: "tree.gedcomImport" });
  if (!warnings.length) return null;
  return (
    <section className="gedcom-report">
      <h4><Badge tone="warning">{t("warnings", { count: warnings.length })}</Badge></h4>
      <ul className="gedcom-report-list">
        {warnings.map(({ line, code, message }, index) => {
          const prefix = warningPrefixes[code];
          const value = prefix && message?.startsWith(prefix) ? message.slice(prefix.length) : message;
          const detail = t(`warning.${code}`, { value, defaultValue: message || t("warning.other") });
          return <li key={index}>{line != null ? t("lineDetail", { line, detail }) : detail}</li>;
        })}
      </ul>
    </section>
  );
}

export function GedcomPreviewStep({ preview, file }) {
  const { t } = useTranslation(undefined, { keyPrefix: "tree.gedcomImport" });
  if (!preview) return null;
  return (
    <>
      <p>{file.name}</p>
      <Metrics values={{ people: preview.people.length, families: preview.families.length, duplicateCount: preview.duplicates.length }} />
      {!preview.people.length && <p>{t("emptyFile")}</p>}
      {!preview.duplicates.length && <p>{t("noDuplicates")}</p>}
      <Warnings warnings={preview.warnings} />
    </>
  );
}

export function GedcomConfirmStep({ file, clanName, preview, estimate }) {
  const { t } = useTranslation(undefined, { keyPrefix: "tree.gedcomImport" });
  return (
    <>
      <dl className="gedcom-details">
        <div><dt>{t("destination")}</dt><dd>{clanName}</dd></div>
        <div><dt>{t("file")}</dt><dd>{file.name}</dd></div>
      </dl>
      <Metrics values={estimate} />
      {estimate.skipped > 0 && <p>{t("skipImpact")}</p>}
      {estimate.merged > 0 && <p>{t("mergeImpact")}</p>}
      <Warnings warnings={preview.warnings} />
    </>
  );
}

function conflictValue(value, empty) {
  if (value == null || value === "") return empty;
  return typeof value === "object" ? JSON.stringify(value) : String(value);
}

export function GedcomResultStep({ result }) {
  const { t } = useTranslation(undefined, { keyPrefix: "tree.gedcomImport" });
  const headingId = useId();
  const { created, merged, skipped, conflicts = [], warnings } = result;
  return (
    <>
      <p role="status"><Badge tone="success">{t("success")}</Badge></p>
      <Metrics values={{ createdPeople: created.people, createdFamilies: created.families, createdChildren: created.children, merged, skipped }} />
      {conflicts.length > 0 && (
        <section className="gedcom-report" aria-labelledby={headingId}>
          <h4 id={headingId}>{t("conflictHeading", { count: conflicts.length })}</h4>
          <ul className="gedcom-report-list">
            {conflicts.map(({ importRef, targetPersonId, field, existing, incoming }, index) => (
              <li key={index}>
                <strong>{t("conflictRecord", { importRef, targetPersonId, field: t(`fields.${field}`, { defaultValue: field }) })}</strong>
                <div>{t("existing", { value: conflictValue(existing, t("emptyValue")) })}</div>
                <div>{t("incoming", { value: conflictValue(incoming, t("emptyValue")) })}</div>
              </li>
            ))}
          </ul>
        </section>
      )}
      <Warnings warnings={warnings} />
    </>
  );
}
