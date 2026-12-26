import { selectedChildren } from "../../model/accountRelations.js";

function ParentFields({ t, relations }) {
  const { relationForm, updateRelationField, relationLoading, relationPersonOptions } = relations;
  return (
    <>
      <label className="relation-field">
        <span>{t("manager.accounts.form.parentFather")}</span>
        <select
          className="mgr-field"
          name="parent_father_id"
          value={relationForm.parent_father_id}
          onChange={updateRelationField}
          disabled={relationLoading}
        >
          <option value="">{t("manager.accounts.form.parentFatherPrompt")}</option>
          {relationPersonOptions.map((member) => (
            <option key={member.personId} value={member.personId}>
              {member.label}
            </option>
          ))}
        </select>
      </label>

      <label className="relation-field">
        <span>{t("manager.accounts.form.parentMother")}</span>
        <select
          className="mgr-field"
          name="parent_mother_id"
          value={relationForm.parent_mother_id}
          onChange={updateRelationField}
          disabled={relationLoading}
        >
          <option value="">{t("manager.accounts.form.parentMotherPrompt")}</option>
          {relationPersonOptions.map((member) => (
            <option key={member.personId} value={member.personId}>
              {member.label}
            </option>
          ))}
        </select>
      </label>
    </>
  );
}

function RelationFields({ t, relations, familyStatusLabel }) {
  const {
    relationForm, updateRelationField, relationLoading, relationDetails, relationPersonOptions,
    updateChildrenSelection,
  } = relations;
  return (
    <div className="member-pro-form-grid">
      <label className="relation-field">
        <span>{t("manager.accounts.form.marriageTitle")}</span>
        <select
          className="mgr-field"
          name="family_id"
          value={relationForm.family_id}
          onChange={updateRelationField}
          disabled={relationLoading}
        >
          <option value="">{t("manager.accounts.form.marriagePrompt")}</option>
          {(relationDetails?.marriage?.families || []).map((family) => (
            <option key={family.family_id || family.id} value={family.family_id || family.id}>
              {`#${family.family_id || family.id} - ${family.spouse_name || t("manager.accounts.form.noSpouse")} (${familyStatusLabel(family)})`}
            </option>
          ))}
        </select>
      </label>

      <ParentFields t={t} relations={relations} />

      <label className="relation-field">
        <span>{t("manager.accounts.form.spouse")}</span>
        <select
          className="mgr-field"
          name="spouse_id"
          value={relationForm.spouse_id}
          onChange={updateRelationField}
          disabled={relationLoading}
        >
          <option value="">{t("manager.accounts.form.spousePrompt")}</option>
          {relationPersonOptions.map((member) => (
            <option key={member.personId} value={member.personId}>
              {member.label}
            </option>
          ))}
        </select>
      </label>

      <label className="relation-field">
        <span>{t("manager.accounts.form.children")}</span>
        <select
          className="mgr-field relation-children-select"
          multiple
          value={selectedChildren(relationForm)}
          onChange={updateChildrenSelection}
          disabled={relationLoading}
        >
          {relationPersonOptions.map((member) => (
            <option key={member.personId} value={member.personId}>
              {member.label}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}

function RelationSummary({ t, relationDetails, familyStatusLabel }) {
  return (
    <>
      <div className="relation-summary">
        <strong>{t("manager.accounts.form.currentRelations")}</strong>
        <span>{t("manager.accounts.form.parentFather")}: {relationDetails?.bloodline?.parent_father_name || t("manager.accounts.form.noInfo")}</span>
        <span>{t("manager.accounts.form.parentMother")}: {relationDetails?.bloodline?.parent_mother_name || t("manager.accounts.form.noInfo")}</span>
        <span>{t("manager.accounts.form.spouse")}: {relationDetails?.marriage?.spouse_name || t("manager.accounts.form.noInfo")}</span>
        <span>
          {t("manager.accounts.form.children")}:{" "}
          {relationDetails?.marriage?.children?.length
            ? relationDetails.marriage.children.map((child) => child.name).join(", ")
            : t("manager.accounts.form.noInfo")}
        </span>
      </div>

      <div className="relation-summary">
        {(relationDetails?.marriage?.families || []).map((family) => (
          <span key={family.family_id || family.id}>
            {t("manager.accounts.form.familyLine", {
              id: family.family_id || family.id, spouse: family.spouse_name || t("manager.accounts.form.noSpouse"), status: familyStatusLabel(family),
              children: family.children?.map((child) => child.name || child.display_name).join(", ") || t("manager.accounts.form.noInfo"),
            })}
          </span>
        ))}
      </div>
    </>
  );
}

export default function AccountRelations({ t, relations }) {
  const {
    relationOpen, setRelationOpen, saveRelations, relationAccountId, selectRelationMember,
    memberOptions, relationDetails, relationMessage, relationLoading, relationSaving,
  } = relations;
  const familyStatusLabel = ({ relationship_status: status = "" }) => t(`manager.accounts.form.familyStatus.${status || "active"}`, { defaultValue: status });

  return (
    <div className="member-pro-tools-grid">
      {relationOpen && (
        <div className="member-pro-panel">
          <div className="member-pro-panel-head">
            <div>
              <h3>{t("manager.accounts.form.linkTitle")}</h3>
              <p>{t("manager.accounts.form.linkDescription")}</p>
            </div>

            <button
              className="member-pro-icon-btn"
              aria-label={t("common.close")}
              type="button"
              onClick={() => setRelationOpen(false)}
            >
              ×
            </button>
          </div>

          <form className="member-pro-form" onSubmit={saveRelations}>
            <label className="relation-field">
              <span>{t("manager.accounts.form.selectMember")}</span>
              <select
                className="mgr-field"
                value={relationAccountId}
                onChange={selectRelationMember}
              >
                <option value="">{t("manager.accounts.form.selectMemberPrompt")}</option>
                {memberOptions.map((member) => (
                  <option key={member.accountId} value={member.accountId}>
                    {member.label}
                  </option>
                ))}
              </select>
            </label>

            {relationAccountId && (
              <>
                <RelationFields t={t} relations={relations} familyStatusLabel={familyStatusLabel} />
                <RelationSummary t={t} relationDetails={relationDetails} familyStatusLabel={familyStatusLabel} />

                {relationMessage && <div className="mgr-subtle">{relationMessage}</div>}

                <button
                  className="mgr-btnPrimary"
                  type="submit"
                  disabled={relationLoading || relationSaving}
                >
                  {relationSaving ? t("manager.accounts.actions.saving") : t("manager.accounts.actions.save")}
                </button>
              </>
            )}
          </form>
        </div>
      )}
    </div>
  );
}
