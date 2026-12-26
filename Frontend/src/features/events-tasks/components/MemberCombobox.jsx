import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { filterMembers, fullName } from "../model/taskView.js";

function MemberMenu({ t, search, setSearch, selectFiltered, filteredMembers, value, onChange, selectedIds, toggleMember }) {
  return (
    <div className="task-combobox-menu">
      <input aria-label={t("common.search")}
        className="task-combobox-search"
        value={search}
        onChange={(event) => setSearch(event.target.value)}
        placeholder={t("eventsTasks.placeholders.searchByNameId")}
        autoFocus
      />
      <div className="task-combobox-tools">
        <button type="button" onClick={selectFiltered} disabled={!filteredMembers.length}>
          {t("eventsTasks.actions.selectFiltered")}
        </button>
        <button type="button" onClick={() => onChange([])} disabled={!value.length}>
          {t("common.deselect")}
        </button>
      </div>
      <div className="task-combobox-list" role="listbox" aria-multiselectable="true">
        {filteredMembers.map((member) => {
          const id = String(member.account_id);
          return (
            <label className="task-combobox-option" key={id}>
              <input type="checkbox" checked={selectedIds.has(id)} onChange={() => toggleMember(id)} />
              <span>{fullName(member)}</span>
            </label>
          );
        })}
        {!filteredMembers.length && <div className="task-combobox-empty">{t("eventsTasks.placeholders.noMemberFound")}</div>}
      </div>
    </div>
  );
}

export default function MemberCombobox({ members, value, onChange, disabled = false }) {
  const { t } = useTranslation();
  const rootRef = useRef(null);
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const selectedIds = useMemo(() => new Set(value.map((id) => String(id))), [value]);
  const selectedMembers = useMemo(
    () => members.filter((member) => selectedIds.has(String(member.account_id))),
    [members, selectedIds]
  );
  const filteredMembers = useMemo(() => filterMembers(members, search), [members, search]);

  useEffect(() => {
    if (!open) return undefined;
    const onPointerDown = (event) => {
      if (rootRef.current && !rootRef.current.contains(event.target)) setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [open]);

  const toggleMember = (accountId) => {
    const id = String(accountId);
    const next = selectedIds.has(id) ? value.filter((item) => String(item) !== id) : [...value, id];
    onChange(next);
  };

  const selectFiltered = () => {
    const next = new Set(value.map((id) => String(id)));
    filteredMembers.forEach((member) => next.add(String(member.account_id)));
    onChange([...next]);
  };

  return (
    <div className="task-combobox" ref={rootRef}>
      <button
        type="button"
        className="task-combobox-button"
        disabled={disabled}
        onClick={() => setOpen((current) => !current)}
        aria-haspopup="listbox"
        aria-expanded={open}
      >
        <span>{selectedMembers.length ? t("eventsTasks.placeholders.peopleSelected", { count: selectedMembers.length }) : t("eventsTasks.placeholders.selectAssignee")}</span>
        <span className="material-symbols-outlined">expand_more</span>
      </button>

      {open && (
        <MemberMenu
          t={t} search={search} setSearch={setSearch} selectFiltered={selectFiltered}
          filteredMembers={filteredMembers} value={value} onChange={onChange}
          selectedIds={selectedIds} toggleMember={toggleMember}
        />
      )}

      <div className="task-selected">
        {selectedMembers.map((member) => (
          <span key={member.account_id}>
            {fullName(member)}
            <button type="button" onClick={() => toggleMember(member.account_id)} aria-label={t("eventsTasks.form.deselectMember", { name: fullName(member) })}>
              <span className="material-symbols-outlined">close</span>
            </button>
          </span>
        ))}
        {!selectedMembers.length && <small>{t("eventsTasks.placeholders.comboboxHint")}</small>}
      </div>
    </div>
  );
}
