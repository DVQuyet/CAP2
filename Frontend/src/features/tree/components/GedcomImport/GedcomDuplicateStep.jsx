import { useId, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button, Field, Select } from "../../../../shared/components/ui";
import { GEDCOM_ACTIONS, isResolved, mergeTargets, planBulkDecisions } from "../../model/gedcomImport.js";

const PAGE_SIZE = 10;

function DecisionSelect({ t, value, onChange, mergeDisabled = false, ...props }) {
  return (
    <Select value={value || ""} onChange={(event) => onChange(event.target.value)} {...props}>
      <option value="">{t("undecided")}</option>
      {GEDCOM_ACTIONS.map((action) => (
        <option key={action} value={action} disabled={action === "merge" && mergeDisabled}>{t(action)}</option>
      ))}
    </Select>
  );
}

function CandidateList({ row, sourcePeople, existingPeople, t }) {
  const { t: translate } = useTranslation();
  return (
    <ul className="gedcom-candidates">
      {row.candidates.map((candidate) => {
        const person = candidate.importRef ? sourcePeople.get(candidate.importRef) : existingPeople.get(Number(candidate.id));
        const name = candidate.display_name || candidate.importRef || t("profileId", { id: candidate.id });
        return (
          <li key={candidate.importRef || candidate.id}>
            <strong>{name}</strong>
            {candidate.importRef && <div>{t("candidateInFile", { ref: candidate.importRef })}</div>}
            {person?.birth_date && <div>{t("birthYear", { value: String(person.birth_date).slice(0, 4) })}</div>}
            {person?.generation > 0 && <div>{t("generation", { value: person.generation })}</div>}
            <small>{(candidate.reasons ?? []).map(({ code }) => translate(`duplicates.reason.${code}`, { defaultValue: code })).join(" · ")}</small>
          </li>
        );
      })}
    </ul>
  );
}

function DuplicateRow({ row, sourcePeople, existingPeople, choice, checked, toggle, update, t }) {
  const person = sourcePeople.get(row.importRef);
  const name = person?.display_name || row.importRef;
  const targets = mergeTargets(row);
  return (
    <tr role="row">
      <td role="cell">
        <label className="gedcom-select-row">
          <input type="checkbox" checked={checked} onChange={toggle} aria-label={t("selectRecord", { name, ref: row.importRef })} />
        </label>
      </td>
      <th scope="row" role="rowheader">
        <strong>{name}</strong>
        {name !== row.importRef && <div>{row.importRef}</div>}
        {person?.birth_date && <div>{t("birthYear", { value: person.birth_date.slice(0, 4) })}</div>}
      </th>
      <td role="cell">
        <span className="gedcom-mobile-label">{t("candidates")}</span>
        <CandidateList row={row} sourcePeople={sourcePeople} existingPeople={existingPeople} t={t} />
      </td>
      <td role="cell">
        <Field label={t("recordDecision", { ref: row.importRef })}>
          <DecisionSelect t={t} value={choice?.action} mergeDisabled={!targets.length} data-gedcom-decision
            onChange={(action) => update(action ? { action } : null)} />
        </Field>
        {choice?.action === "merge" && (
          <Field label={t("targetLabel", { ref: row.importRef })}>
            <Select value={choice.targetPersonId ?? ""} onChange={(event) => update({ action: "merge", targetPersonId: event.target.value || undefined })}>
              <option value="">{t("chooseTarget")}</option>
              {targets.map(({ id, display_name }) => (
                <option key={id} value={id}>{t("targetOption", { name: display_name || t("unnamed"), id })}</option>
              ))}
            </Select>
          </Field>
        )}
        {!targets.length && <small>{t("noExistingTarget")}</small>}
      </td>
    </tr>
  );
}

function BulkActions({ t, selected, select, action, setAction, plan, apply }) {
  if (!selected.size) return null;
  return (
    <section className="gedcom-bulk">
      <div className="gedcom-controls">
        <span>{t("selected", { count: selected.size })}</span>
        <Button variant="ghost" onClick={() => select(new Set())}>{t("clearSelection")}</Button>
      </div>
      <Field label={t("bulkAction")}>
        <DecisionSelect t={t} value={action} onChange={setAction} />
      </Field>
      {action && (
        <>
          <p>{t("bulkScope", plan)} {plan.remaining > 0 && t("bulkMergeReason")}</p>
          <Button onClick={apply} disabled={!plan.eligible}>{t("apply", { count: plan.eligible })}</Button>
        </>
      )}
    </section>
  );
}

function DuplicateTable({ visible, selection, sourcePeople, existingPeople, wizard, listRef, update, t }) {
  const all = visible.length > 0 && visible.every(({ importRef }) => selection.selected.has(importRef));
  const partial = !all && selection.selected.size > 0;
  return (
    <>
      {visible.length > 0 && (
        <label className="gedcom-controls gedcom-select-row">
          <input type="checkbox" checked={all} ref={(node) => { if (node) node.indeterminate = partial; }}
            onChange={() => selection.setSelected(new Set(all ? [] : visible.map(({ importRef }) => importRef)))} />
          {t("selectPage")}
        </label>
      )}
      {!visible.length ? <p>{t("noneLeft")}</p> : (
        <table className="gedcom-table" role="table" ref={listRef}>
          <caption className="gedcom-visually-hidden">{t("duplicateCount")}</caption>
          <thead role="rowgroup"><tr role="row">
            <th scope="col">{t("selection")}</th><th scope="col">{t("sourcePerson")}</th>
            <th scope="col">{t("candidates")}</th><th scope="col">{t("decision")}</th>
          </tr></thead>
          <tbody role="rowgroup">
            {visible.map((row, index) => (
              <DuplicateRow key={row.importRef} row={row} sourcePeople={sourcePeople} existingPeople={existingPeople}
                choice={wizard.choices[row.importRef]} checked={selection.selected.has(row.importRef)}
                toggle={() => selection.toggle(row.importRef)} update={(choice) => update(row, index, choice)} t={t} />
            ))}
          </tbody>
        </table>
      )}
    </>
  );
}

function useDuplicatePage(wizard) {
  const [unresolvedOnly, setFilter] = useState(false);
  const [page, setPage] = useState(0);
  const [selected, setSelected] = useState(new Set());
  const [action, setAction] = useState("");
  const [applied, setApplied] = useState(null);
  const filtered = unresolvedOnly ? wizard.duplicates.filter((row) => !isResolved(row, wizard.choices[row.importRef])) : wizard.duplicates;
  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const current = Math.min(page, pageCount - 1);
  const visible = filtered.slice(current * PAGE_SIZE, (current + 1) * PAGE_SIZE);
  const selectedOnPage = new Set(visible.map(({ importRef }) => importRef).filter((ref) => selected.has(ref)));
  const plan = planBulkDecisions(wizard.duplicates, selectedOnPage, wizard.choices, action);

  function changePage(next) {
    setPage(next);
    setSelected(new Set());
  }

  function toggle(ref) {
    const next = new Set(selectedOnPage);
    if (next.has(ref)) next.delete(ref);
    else next.add(ref);
    setSelected(next);
  }

  function apply() {
    wizard.setChoices((previous) => ({ ...previous, ...plan.changes }));
    setSelected(new Set());
    setApplied(plan.eligible);
  }

  return { unresolvedOnly, setFilter, visible, selected: selectedOnPage, setSelected, toggle, action, setAction, applied, plan, apply, current, pageCount, changePage };
}

export default function GedcomDuplicateStep({ wizard, people }) {
  const { t } = useTranslation(undefined, { keyPrefix: "tree.gedcomImport" });
  const page = useDuplicatePage(wizard);
  const sourcePeople = useMemo(() => new Map(wizard.preview.people.map((person) => [person.importRef, person])), [wizard.preview]);
  const existingPeople = useMemo(() => new Map(people.map((person) => [Number(person.id), person])), [people]);
  const filterRef = useRef(null);
  const listRef = useRef(null);
  const choicesId = useId();

  function update(row, index, choice) {
    if (page.unresolvedOnly && isResolved(row, choice)) {
      const next = listRef.current.querySelectorAll("[data-gedcom-decision]")[index + 1];
      (next || filterRef.current)?.focus();
      const selected = new Set(page.selected);
      selected.delete(row.importRef);
      page.setSelected(selected);
    }
    wizard.setChoices((previous) => ({ ...previous, [row.importRef]: choice }));
  }

  return (
    <>
      <div className="gedcom-controls">
        <Field label={t("filter")} id={choicesId}>
          <Select ref={filterRef} value={page.unresolvedOnly ? "unresolved" : "all"} onChange={(event) => {
            page.setFilter(event.target.value === "unresolved");
            page.changePage(0);
          }}>
            <option value="all">{t("all")}</option>
            <option value="unresolved">{t("unresolvedOnly")}</option>
          </Select>
        </Field>
        <p role="status">{t("remaining", { count: wizard.unresolved })}
          {page.applied != null && ` · ${t("applied", { count: page.applied })}`}
        </p>
      </div>
      <BulkActions t={t} selected={page.selected} select={page.setSelected} action={page.action}
        setAction={page.setAction} plan={page.plan} apply={() => { filterRef.current?.focus(); page.apply(); }} />
      <DuplicateTable visible={page.visible} selection={page} sourcePeople={sourcePeople} existingPeople={existingPeople}
        wizard={wizard} listRef={listRef} update={update} t={t} />
      {page.pageCount > 1 && (
        <div className="gedcom-controls">
          <Button onClick={() => page.changePage(page.current - 1)} disabled={page.current === 0}>{t("previousPage")}</Button>
          <span>{t("pageNumber", { page: page.current + 1, total: page.pageCount })}</span>
          <Button onClick={() => page.changePage(page.current + 1)} disabled={page.current + 1 === page.pageCount}>{t("nextPage")}</Button>
        </div>
      )}
    </>
  );
}
