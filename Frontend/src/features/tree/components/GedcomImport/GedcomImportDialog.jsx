import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { useConfirm } from "../../../../shared/components/confirmContext";
import { Button, Modal, Skeleton } from "../../../../shared/components/ui";
import useGedcomImport from "../../hooks/useGedcomImport";
import { fileIssue } from "../../model/gedcomImport.js";
import GedcomDuplicateStep from "./GedcomDuplicateStep";
import { GedcomConfirmStep, GedcomFileStep, GedcomPreviewStep, GedcomResultStep, GedcomStepper } from "./GedcomImportSteps";
import "../../styles/GedcomImport.css";

function DialogFooter({ wizard, close, changeFile, blockedId }) {
  const { t } = useTranslation(undefined, { keyPrefix: "tree.gedcomImport" });
  const { step, preview, busy, file, issue, unresolved, ready, submit, goTo } = wizard;
  const blocked = issue?.recovery;
  const hasDuplicates = wizard.duplicates.length > 0;
  if (step === 5) return <Button variant="primary" onClick={close}>{t("returnToTree")}</Button>;
  if (blocked === "close") return <Button onClick={close}>{t("close")}</Button>;
  if (blocked === "replay") return (
    <>
      <Button onClick={close}>{t("close")}</Button>
      <Button variant="primary" onClick={() => submit("commit")}>{t("checkResult")}</Button>
    </>
  );
  const submitPreview = step === 1 || (step === 2 && !preview);
  const actions = {
    2: { label: hasDuplicates ? "resolve" : "review", next: hasDuplicates ? 3 : 4, disabled: !preview?.people.length },
    3: { label: "review", next: 4, disabled: unresolved > 0 },
    4: { label: "confirmImport", disabled: !ready || blocked === "edit" || blocked === "changeFile" },
  };
  const primary = actions[step];
  return (
    <>
      {step === 1 && <Button variant="ghost" onClick={close} disabled={busy}>{t("cancel")}</Button>}
      {step === 2 && <Button variant="ghost" onClick={changeFile} disabled={busy}>{t("changeFile")}</Button>}
      {step > 2 && (
        <Button variant="ghost" disabled={busy} onClick={() => goTo(step === 4 && !hasDuplicates ? 2 : step - 1)}>{t("back")}</Button>
      )}
      {blocked === "changeFile" && step > 2 && <Button onClick={changeFile} disabled={busy}>{t("changeFile")}</Button>}
      {submitPreview ? (
        <Button variant="primary" busy={busy} disabled={!file || Boolean(fileIssue(file)) || blocked === "changeFile"} onClick={() => submit("preview")}>
          {t("preview")}
        </Button>
      ) : (
        <Button variant="primary" busy={busy} disabled={primary.disabled} aria-describedby={blockedId}
          onClick={() => step === 4 ? submit("commit") : goTo(primary.next)}>
          {t(primary.label)}
        </Button>
      )}
    </>
  );
}

export default function GedcomImportDialog({ clanName, clanId, people, onClose, onImported }) {
  const { t, i18n } = useTranslation(undefined, { keyPrefix: "tree.gedcomImport" });
  const confirm = useConfirm();
  const wizard = useGedcomImport(clanId);
  const { busy, estimate, file, issue, preview, ready, result, step, unresolved } = wizard;
  const fileRef = useRef(null);
  const headingRef = useRef(null);
  const errorRef = useRef(null);

  useEffect(() => {
    const target = issue ? errorRef.current : step === 1 ? fileRef.current : headingRef.current;
    target?.focus();
    target?.scrollIntoView({ block: "nearest" });
  }, [issue, step]);

  async function discard() {
    return !preview && issue?.recovery !== "replay" || await confirm({
      title: t("discardTitle"),
      message: t(issue?.recovery === "replay" ? "discardUnknown" : "discardMessage"),
      confirmText: t("discard"),
      cancelText: t("keepEditing"),
      tone: "danger",
    });
  }

  async function close() {
    if (wizard.inFlight.current || (!result && !await discard())) return;
    onClose();
    if (result || issue?.recovery === "replay") onImported();
  }

  async function changeFile() {
    if (wizard.inFlight.current || !await discard()) return;
    if (fileRef.current) fileRef.current.value = "";
    wizard.selectFile(null);
  }

  const blockedMessage = step === 3 && unresolved ? t("remaining", { count: unresolved })
    : step === 4 && !ready ? t("noChanges") : null;
  const blockedId = blockedMessage ? "gedcom-import-blocked" : undefined;
  const detail = i18n.resolvedLanguage === "vi" && issue?.detailVi;
  const error = issue && (detail || t(`errors.${issue.key}`, issue.values));
  return (
    <Modal open size="lg" className="gedcom-dialog" title={t("title")} description={clanName} closeLabel={t("close")}
      initialFocusRef={fileRef} dismissOnBackdrop={false} showClose={!busy} onClose={close}
      footer={<DialogFooter wizard={wizard} close={close} changeFile={changeFile} blockedId={blockedId} />}>
      <GedcomStepper step={step} headingRef={headingRef} />
      <div role="status">{busy && <p>{t(step === 4 ? "committing" : "reading")}</p>}</div>
      <div className="gedcom-content" aria-busy={busy || undefined}>
        {error && <p className="gedcom-error" role="alert" ref={errorRef} tabIndex={-1}>
          {issue.line != null ? t("lineDetail", { line: issue.line, detail: error }) : error}
        </p>}
        {step === 1 && <GedcomFileStep file={file} busy={busy} selectFile={wizard.selectFile} inputRef={fileRef} />}
        {busy && step !== 4 && <div aria-hidden="true"><Skeleton lines={2} /></div>}
        {step === 2 && <GedcomPreviewStep preview={preview} file={file} />}
        {step === 3 && <GedcomDuplicateStep wizard={wizard} people={people} />}
        {step === 4 && <GedcomConfirmStep file={file} clanName={clanName} preview={preview} estimate={estimate} />}
        {step === 5 && <GedcomResultStep result={result} />}
        {blockedMessage && <p id={blockedId}>{blockedMessage}</p>}
      </div>
    </Modal>
  );
}
