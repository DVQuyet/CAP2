import { PASSWORD_MIN_LENGTH } from "../../../../shared/utils/passwordPolicy";
import { AI_RELATION_TYPE_OPTIONS, normalizeAiNameKey, existingPersonOptionLabel } from "../../utils/tree-editor/genealogyAiDraft.js";

function MemberDetails({ member, ai, t }) {
  const { genealogyAiSaving, genealogyAiExistingMatches, updateGenealogyAiDraftMember } = ai;
  return (
    <>
      <div className="fte-aiDraftFields">
        <label>
          {t("tree.genealogyAi.gender")}
          <select value={member.gender} onChange={(event) => updateGenealogyAiDraftMember(member.temporary_id, { gender: event.target.value })} disabled={genealogyAiSaving}>
            <option value="">{t("tree.genealogyAi.unknown")}</option>
            <option value="male">{t("tree.genealogyAi.male")}</option>
            <option value="female">{t("tree.genealogyAi.female")}</option>
          </select>
        </label>
        <label>
          {t("tree.genealogyAi.status")}
          <select
            value={member.is_living || ""}
            onChange={(event) => {
              const value = event.target.value;
              updateGenealogyAiDraftMember(member.temporary_id, {
                is_living: value,
                ...(value === "1" ? { death_year: "", death_date: "" } : { account_email: "", account_password: "" }),
              });
            }}
            disabled={genealogyAiSaving || genealogyAiExistingMatches.has(member.temporary_id)}
          >
            <option value="">{t("tree.historical.livingUnknown")}</option>
            <option value="1">{t("tree.inspector.fields.statusOptions.living")}</option>
            <option value="0">{t("tree.inspector.fields.statusOptions.deceased")}</option>
          </select>
        </label>
      </div>
      <div className="fte-aiDraftFields">
        <label>
          {t("tree.genealogyAi.birthDate")}
          <input type="date" value={member.birth_date} onChange={(event) => updateGenealogyAiDraftMember(member.temporary_id, { birth_date: event.target.value })} disabled={genealogyAiSaving} />
        </label>
        <label>
          {t("tree.genealogyAi.deathDate")}
          <input type="date" value={member.death_date} onChange={(event) => updateGenealogyAiDraftMember(member.temporary_id, { death_date: event.target.value })} disabled={genealogyAiSaving || member.is_living === "1"} />
        </label>
      </div>
      {member.is_living === "1" && !genealogyAiExistingMatches.has(member.temporary_id) ? (
        <div className="fte-aiAccountFields">
          <label>
            {t("tree.genealogyAi.accountEmail")}
            <input
              type="email"
              value={member.account_email || ""}
              onChange={(event) => updateGenealogyAiDraftMember(member.temporary_id, { account_email: event.target.value })}
              disabled={genealogyAiSaving}
            />
          </label>
          <label>
            {t("tree.genealogyAi.accountPassword")}
            <input
              type="password"
              value={member.account_password || ""}
              onChange={(event) => updateGenealogyAiDraftMember(member.temporary_id, { account_password: event.target.value })}
              disabled={genealogyAiSaving}
              minLength={PASSWORD_MIN_LENGTH}
            />
          </label>
          <small>{t("tree.genealogyAi.accountCreateHint")}</small>
        </div>
      ) : null}
      <label>
        {t("tree.genealogyAi.notes")}
        <textarea value={member.notes} onChange={(event) => updateGenealogyAiDraftMember(member.temporary_id, { notes: event.target.value })} disabled={genealogyAiSaving} rows={2} />
      </label>
    </>
  );
}

function DraftMember({ member, ai, t }) {
  const { genealogyAiSaving, existingPeopleByAiName, genealogyAiExistingMatches, updateGenealogyAiDraftMember } = ai;
  return (
    <div className="fte-aiDraftItem">
      <div className="fte-aiDraftItemHead">
        <strong>{member.temporary_id}</strong>
        <span>
          {genealogyAiExistingMatches.has(member.temporary_id)
            ? t("tree.genealogyAi.existingMatched")
            : `${t("tree.genealogyAi.confidence")}: ${member.confidence || "?"}`}
        </span>
      </div>
      <label>
        {t("tree.genealogyAi.fullName")}
        <input value={member.full_name} onChange={(event) => updateGenealogyAiDraftMember(member.temporary_id, { full_name: event.target.value })} disabled={genealogyAiSaving} />
      </label>
      {(existingPeopleByAiName.get(normalizeAiNameKey(member.full_name)) || []).length ? (
        <label>
          {t("tree.genealogyAi.existingPerson")}
          <select
            value={member.existing_person_id}
            onChange={(event) => updateGenealogyAiDraftMember(member.temporary_id, { existing_person_id: event.target.value })}
            disabled={genealogyAiSaving}
          >
            <option value="">{t("tree.genealogyAi.createNewPerson")}</option>
            {(existingPeopleByAiName.get(normalizeAiNameKey(member.full_name)) || []).map((person) => (
              <option key={person.id} value={person.id}>
                {existingPersonOptionLabel(person, t)}
              </option>
            ))}
          </select>
          {(existingPeopleByAiName.get(normalizeAiNameKey(member.full_name)) || []).length > 1 && !member.existing_person_id ? (
            <small>{t("tree.genealogyAi.selectExistingHint")}</small>
          ) : null}
        </label>
      ) : null}
      <MemberDetails member={member} ai={ai} t={t} />
    </div>
  );
}

function DraftRelationship({ relation, ai, t }) {
  const {
    genealogyAiDraftMembers, genealogyAiSaving, updateGenealogyAiDraftRelationship,
    removeGenealogyAiDraftRelationship,
  } = ai;
  return (
    <div className="fte-aiDraftItem">
      <div className="fte-aiDraftItemHead">
        <strong>{relation.draft_id}</strong>
        <button type="button" className="fte-aiSmallDanger" onClick={() => removeGenealogyAiDraftRelationship(relation.draft_id)} disabled={genealogyAiSaving} title={t("common.delete")} aria-label={t("common.delete")}>
          <span className="material-symbols-outlined">delete</span>
        </button>
      </div>
      <label>
        {t("tree.genealogyAi.relationshipType")}
        <select value={relation.type} onChange={(event) => updateGenealogyAiDraftRelationship(relation.draft_id, { type: event.target.value })} disabled={genealogyAiSaving}>
          {AI_RELATION_TYPE_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {t(option.labelKey)}
            </option>
          ))}
        </select>
      </label>
      {relation.type === "parent_child" ? (
        <>
          <div className="fte-aiDraftFields">
            <label>
              {t("tree.genealogyAi.parent")}
              <select value={relation.parent} onChange={(event) => updateGenealogyAiDraftRelationship(relation.draft_id, { parent: event.target.value })} disabled={genealogyAiSaving}>
                <option value="">?</option>
                {genealogyAiDraftMembers.map((member) => <option key={member.temporary_id} value={member.temporary_id}>{member.temporary_id} - {member.full_name || t("tree.genealogyAi.unknownName")}</option>)}
              </select>
            </label>
            <label>
              {t("tree.genealogyAi.child")}
              <select value={relation.child} onChange={(event) => updateGenealogyAiDraftRelationship(relation.draft_id, { child: event.target.value })} disabled={genealogyAiSaving}>
                <option value="">?</option>
                {genealogyAiDraftMembers.map((member) => <option key={member.temporary_id} value={member.temporary_id}>{member.temporary_id} - {member.full_name || t("tree.genealogyAi.unknownName")}</option>)}
              </select>
            </label>
          </div>
          <label>
            {t("tree.genealogyAi.parentRole")}
            <select value={relation.parent_role} onChange={(event) => updateGenealogyAiDraftRelationship(relation.draft_id, { parent_role: event.target.value })} disabled={genealogyAiSaving}>
              <option value="father">{t("tree.genealogyAi.father")}</option>
              <option value="mother">{t("tree.genealogyAi.mother")}</option>
            </select>
          </label>
        </>
      ) : (
        <div className="fte-aiDraftFields">
          <label>
            {t("tree.genealogyAi.from")}
            <select value={relation.from} onChange={(event) => updateGenealogyAiDraftRelationship(relation.draft_id, { from: event.target.value })} disabled={genealogyAiSaving}>
              <option value="">?</option>
              {genealogyAiDraftMembers.map((member) => <option key={member.temporary_id} value={member.temporary_id}>{member.temporary_id} - {member.full_name || t("tree.genealogyAi.unknownName")}</option>)}
            </select>
          </label>
          <label>
            {t("tree.genealogyAi.to")}
            <select value={relation.to} onChange={(event) => updateGenealogyAiDraftRelationship(relation.draft_id, { to: event.target.value })} disabled={genealogyAiSaving}>
              <option value="">?</option>
              {genealogyAiDraftMembers.map((member) => <option key={member.temporary_id} value={member.temporary_id}>{member.temporary_id} - {member.full_name || t("tree.genealogyAi.unknownName")}</option>)}
            </select>
          </label>
        </div>
      )}
    </div>
  );
}

export function GenealogyAiFields({ ai, t }) {
  const { genealogyAiDraftMembers, genealogyAiDraftRelationships } = ai;
  return (
    <div className="fte-aiEditableGrid">
      <section className="fte-aiDraftSection">
        <h4>{t("tree.genealogyAi.editMembers")}</h4>
        {genealogyAiDraftMembers.length ? (
          <div className="fte-aiDraftList">
            {genealogyAiDraftMembers.map((member) => (
              <DraftMember key={`edit-${member.temporary_id}`} member={member} ai={ai} t={t} />
            ))}
          </div>
        ) : (
          <p>{t("tree.genealogyAi.emptyMembers")}</p>
        )}
      </section>

      <section className="fte-aiDraftSection">
        <h4>{t("tree.genealogyAi.editRelationships")}</h4>
        {genealogyAiDraftRelationships.length ? (
          <div className="fte-aiDraftList">
            {genealogyAiDraftRelationships.map((relation) => (
              <DraftRelationship key={`edit-${relation.draft_id}`} relation={relation} ai={ai} t={t} />
            ))}
          </div>
        ) : (
          <p>{t("tree.genealogyAi.emptyRelationships")}</p>
        )}
      </section>
    </div>
  );
}
