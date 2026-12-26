import { useMemo, useState } from "react";
import { useLanguage } from "../../../../i18n/LanguageContext";
import { fullName } from "../../utils/tree-editor/treePersonUtils";
import { peopleWithoutAccount } from "../../utils/treeValidation.js";
import { recomputeGenerationsAPI, updateGenealogyPolicyAPI } from "../../api";
import useGenealogyAuditData from "../../hooks/useGenealogyAuditData.js";
import { useConfirm } from "../../../../shared/components/confirmContext.js";
import { friendlyErrorMessage } from "../../../../shared/utils/friendlyError";
import { formatDateTime } from "../../../../shared/utils/dateFormat.js";
import "./GenealogyAuditDialog.css";

const SEVERITY_ORDER = ["error", "legal", "warning", "notice"];
const SEVERITY_ICON = { error: "block", legal: "gavel", warning: "warning", notice: "info" };
const NUMBER_FIELDS = [
  ["sameAncestorWarnGenerations", 0, 12],
  ["marriageLawYear", 1800, 2100],
  ["minParentAge", 8, 20],
  ["warnParentAge", 10, 25],
  ["maxMotherAge", 40, 80],
  ["maxFatherAge", 50, 110],
];

// Kiểm tra toàn cây (lỗi, quan hệ trái luật đã/ chưa xác nhận, cảnh báo, đời lệch), lịch sử xác nhận và cài đặt quy tắc.
// Thân hộp thoại gắn lại mỗi lần mở: tab về "issues", xoá thông báo, tải lại dữ liệu.
export default function GenealogyAuditDialog(props) {
  return props.open ? <GenealogyAuditDialogBody {...props} /> : null;
}

function useAuditActions(clanId, onChanged, { audit, reloadAudit, policy, setPolicy }) {
  const { t } = useLanguage();
  const confirm = useConfirm();
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const fixGenerations = async () => {
    const count = audit?.generation_changes?.length || 0;
    if (!await confirm({ message: t("tree.audit.fixGenerationsConfirm", { count }) })) return;
    setSaving(true);
    setMessage("");
    try {
      const result = await recomputeGenerationsAPI(clanId);
      setMessage(result?.message || t("tree.audit.fixGenerationsDone"));
      await onChanged?.();
      reloadAudit();
    } catch (fixError) {
      setMessage(friendlyErrorMessage(fixError, t));
    } finally {
      setSaving(false);
    }
  };

  const savePolicy = async () => {
    setSaving(true);
    setMessage("");
    try {
      const result = await updateGenealogyPolicyAPI(clanId, policy);
      setPolicy(result?.policy || policy);
      setMessage(result?.message || t("tree.audit.policySaved"));
      reloadAudit();
      await onChanged?.();
    } catch (saveError) {
      setMessage(friendlyErrorMessage(saveError, t));
    } finally {
      setSaving(false);
    }
  };
  return { saving, message, fixGenerations, savePolicy };
}

function GenealogyAuditDialogBody({ clanId, people = [], errors, canManage = false, onClose, onFocusPerson, onAudit, onChanged }) {
  const { t } = useLanguage();
  const [tab, setTab] = useState("issues");
  const data = useGenealogyAuditData(clanId, onAudit);
  const { audit, loading, error, reloadAudit, overrides, policy, setPolicy } = data;
  const { saving, message, fixGenerations, savePolicy } = useAuditActions(clanId, onChanged, data);
  return (
    <div className="fte-modalOverlay" role="presentation" onMouseDown={onClose}>
      <div className="fte-modal fte-auditModal fte-auditDialog" role="dialog" aria-modal="true" aria-labelledby="fte-audit-title" onMouseDown={(event) => event.stopPropagation()}>
        <div className="fte-modalHeader fte-auditHeader">
          <div>
            <span>{t("tree.title")}</span>
            <h3 id="fte-audit-title">{t("tree.audit.title")}</h3>
          </div>
          <button type="button" className="fte-iconButton" onClick={onClose} title={t("common.close")} aria-label={t("common.close")}>
            <span className="material-symbols-outlined">close</span>
          </button>
        </div>
        <div className="fte-auditTabs" role="tablist" aria-labelledby="fte-audit-title">
          {["issues", "overrides", "policy"].map((key) => (
            <button key={key} id={`fte-audit-${key}`} type="button" role="tab" aria-selected={tab === key} onClick={() => setTab(key)}>
              {t(`tree.audit.tabs.${key}`)}
            </button>
          ))}
        </div>
        {message && <div className="fte-auditMessage">{message}</div>}
        {error && <div className="fte-auditMessage is-error">{friendlyErrorMessage(error, t)}</div>}
        <div key={tab} className="fte-auditBody" role="tabpanel" aria-labelledby={`fte-audit-${tab}`}>
          {tab === "issues" && loading && <p>{t("tree.audit.loading")}</p>}
          {tab === "issues" && audit && !loading && (
            <AuditIssues audit={audit} people={people} errors={errors} onFocusPerson={onFocusPerson} canManage={canManage}
              saving={saving} fixGenerations={fixGenerations} />
          )}
          {tab === "overrides" && <AuditOverrides overrides={overrides} />}
          {tab === "policy" && <AuditPolicy policy={policy} setPolicy={setPolicy} canManage={canManage} />}
        </div>
        <div className="fte-modalFooter fte-auditFooter">
          {tab === "policy" && canManage && policy ? (
            <button type="button" className="fte-primaryButton" disabled={saving} onClick={savePolicy}>
              <span className="material-symbols-outlined">save</span> {t("tree.audit.savePolicy")}
            </button>
          ) : null}
          {tab === "issues" ? (
            <button type="button" className="fte-ghostButton" disabled={loading} onClick={reloadAudit}>
              <span className="material-symbols-outlined">refresh</span> {t("tree.audit.rerun")}
            </button>
          ) : null}
          <button type="button" className="fte-ghostButton" onClick={onClose}>{t("common.close")}</button>
        </div>
      </div>
    </div>
  );
}

function AuditIssues({ audit, people, errors, onFocusPerson, canManage, saving, fixGenerations }) {
  const { t } = useLanguage();
  const peopleById = useMemo(() => new Map(people.map((person) => [Number(person.id), person])), [people]);
  // `errors` là đúng Map mà trang cây đang dùng, nên số người có lỗi ở hai nơi luôn bằng nhau.
  const errorRows = [...(errors || new Map())];
  const unlinked = useMemo(() => peopleWithoutAccount(people), [people]);
  const issues = (audit?.issues || []).slice().sort((a, b) =>
    SEVERITY_ORDER.indexOf(a.severity) - SEVERITY_ORDER.indexOf(b.severity) || Number(a.confirmed) - Number(b.confirmed));
  const generationChanges = audit?.generation_changes || [];
  const nameOf = (personId) => fullName(peopleById.get(Number(personId)), `#${personId}`);
  const personButton = (id) => <button key={id} type="button" onClick={() => onFocusPerson?.(id)}>{nameOf(id)}</button>;
  return (
    <>
      <p className={`fte-auditTotal ${errorRows.length ? "is-error" : ""}`} role="status">
        {errorRows.length ? t("tree.messages.validationErrorCount", { count: errorRows.length }) : t("tree.audit.allGood")}
      </p>
      <div className="fte-auditSummary">
        {SEVERITY_ORDER.map((severity) => (
          <span key={severity} className={`is-${severity}`}>
            <span className="material-symbols-outlined">{SEVERITY_ICON[severity]}</span>
            {t(`tree.audit.severity.${severity}`)}: {issues.filter((issue) => issue.severity === severity).length}
          </span>
        ))}
      </div>
      {generationChanges.length ? (
        <div className="fte-auditGenerations">
          <p>{t("tree.audit.generationMismatch", { count: generationChanges.length })}</p>
          <small>
            {generationChanges.slice(0, 6).map((change) => `${nameOf(change.person_id)}: ${change.from ?? "?"} → ${change.to}`).join("; ")}
          </small>
          {canManage ? (
            <button type="button" className="fte-primaryButton" disabled={saving} onClick={fixGenerations}>
              <span className="material-symbols-outlined">stairs</span> {t("tree.audit.fixGenerations")}
            </button>
          ) : null}
        </div>
      ) : null}
      <ul className="fte-auditList">
        {issues.map((issue, index) => (
          <li key={`${issue.code}-${index}`} className={`is-${issue.severity} ${issue.confirmed ? "is-confirmed" : ""}`}>
            <span className="material-symbols-outlined">{SEVERITY_ICON[issue.severity] || "info"}</span>
            <div>
              <p>{issue.message}</p>
              <div className="fte-auditPeople">
                {(issue.person_ids || []).map(personButton)}
                {issue.severity === "legal" ? (
                  <em>{issue.confirmed ? t("tree.audit.confirmed") : issue.historical ? t("tree.audit.historicalUnconfirmed") : t("tree.audit.strict")}</em>
                ) : null}
              </div>
            </div>
          </li>
        ))}
      </ul>
      {errorRows.length > 0 && (
        <details className="fte-auditProfiles" open={errorRows.length <= 6}>
          <summary>{t("tree.messages.validationSummary", { count: errorRows.length })}</summary>
          <ul className="fte-auditList">
            {errorRows.map(([id, messages]) => (
              <li key={id}><div><div className="fte-auditPeople">{personButton(id)}</div><small>{messages.join(" · ")}</small></div></li>
            ))}
          </ul>
        </details>
      )}
      {unlinked.length > 0 && (
        <details className="fte-auditProfiles">
          <summary>{t("tree.audit.withoutAccount", { count: unlinked.length })}</summary>
          <div className="fte-auditPeople">{unlinked.map((person) => personButton(person.id))}</div>
        </details>
      )}
    </>
  );
}

function AuditOverrides({ overrides }) {
  const { t, language } = useLanguage();
  if (!overrides.length) return <p>{t("tree.audit.noOverrides")}</p>;
  return (
    <ul className="fte-auditList">
      {overrides.map((item) => (
        <li key={item.id} className={`is-${item.severity}`}>
          <span className="material-symbols-outlined">history_edu</span>
          <div>
            <p>{item.message}</p>
            <small>
              {[
                item.created_at ? formatDateTime(item.created_at, { language }) : "",
                item.confirmed_by ? t("tree.audit.confirmedBy", { name: item.confirmed_by }) : "",
                item.source_type ? t(`tree.historical.sources.${item.source_type}`) : "",
                item.source_note || "",
              ].filter(Boolean).join(" · ")}
            </small>
            {item.reason ? <p className="fte-auditReason">{t("tree.audit.reason", { reason: item.reason })}</p> : null}
          </div>
        </li>
      ))}
    </ul>
  );
}

function AuditPolicy({ policy, setPolicy, canManage }) {
  const { t } = useLanguage();
  if (!policy) return <p>{t("tree.audit.loading")}</p>;
  const change = (key) => (event) => {
    const value = event.target.value;
    setPolicy((current) => ({ ...current, [key]: value }));
  };
  const select = (key, group, options) => (
    <label>
      {t(`tree.audit.policy.${key}`)}
      <select value={policy[key]} disabled={!canManage} onChange={change(key)}>
        {options.map((value) => <option key={value} value={value}>{t(`tree.audit.policy.${group}.${value}`)}</option>)}
      </select>
    </label>
  );
  return (
    <div className="fte-formGrid">
      {select("lineage", "lineages", ["patrilineal", "matrilineal"])}
      {select("region", "regions", ["north", "central", "south"])}
      {NUMBER_FIELDS.map(([key, min, max]) => (
        <label key={key}>
          {t(`tree.audit.policy.${key}`)}
          <input type="number" min={min} max={max} value={policy[key] ?? ""} disabled={!canManage} onChange={change(key)} />
        </label>
      ))}
      {select("sensitiveRelationVisibility", "visibility", ["managers", "public"])}
      <p className="fte-fieldHint is-wide">{t("tree.audit.policy.hint")}</p>
    </div>
  );
}
