import { Trans } from "react-i18next";
import { fullName } from "../../utils/managerData.js";
import { getGenderLabel, getLivingLabel, getStatusLabel } from "../../model/accountList.js";

function AccountFilters({ t, filters }) {
  const {
    search, setSearch, genderFilter, setGenderFilter, livingFilter, setLivingFilter,
    statusFilter, setStatusFilter, generationFilter, setGenerationFilter, generationOptions,
  } = filters;
  return (
    <div className="member-pro-filter-grid">
      <input aria-label={t("common.search")}
        className="mgr-field"
        value={search}
        onChange={(event) => setSearch(event.target.value)}
        placeholder={t("common.search") + "..."}
      />

      <select aria-label={t("common.gender")}
        className="mgr-field"
        value={genderFilter}
        onChange={(e) => setGenderFilter(e.target.value)}
      >
        <option value="">{t("common.all") + " " + t("manager.accounts.form.placeholderGender").toLowerCase()}</option>
        <option value="1">{t("manager.accounts.form.genderMale")}</option>
        <option value="2">{t("manager.accounts.form.genderFemale")}</option>
      </select>

      <select aria-label={t("a11y.living")}
        className="mgr-field"
        value={livingFilter}
        onChange={(e) => setLivingFilter(e.target.value)}
      >
        <option value="">{t("common.all") + " " + t("manager.accounts.form.livingStatus").toLowerCase()}</option>
        <option value="living">{t("manager.accounts.form.statusLiving")}</option>
        <option value="dead">{t("manager.accounts.form.statusDead")}</option>
      </select>

      <select aria-label={t("a11y.status")}
        className="mgr-field"
        value={statusFilter}
        onChange={(e) => setStatusFilter(e.target.value)}
      >
        <option value="">{t("common.all") + " " + t("common.status.title").toLowerCase()}</option>
        <option value="active">{t("common.status.active")}</option>
        <option value="pending">{t("common.status.pending")}</option>
        <option value="rejected">{t("common.status.rejected")}</option>
        <option value="no_account">{t("manager.accounts.status.noAccount")}</option>
      </select>

      <select aria-label={t("a11y.generation")}
        className="mgr-field"
        value={generationFilter}
        onChange={(e) => setGenerationFilter(e.target.value)}
      >
        <option value="">{t("common.all") + " " + t("manager.accounts.form.placeholderGeneration").toLowerCase()}</option>
        {generationOptions.map((generation) => (
          <option key={generation} value={generation}>
            {t("manager.accounts.form.placeholderGeneration")} {generation}
          </option>
        ))}
      </select>
    </div>
  );
}

function AccountRow({ t, member, openEdit }) {
  return (
    <tr className="member-pro-row">
      <td data-label={t("common.member")}>
        <div className="member-pro-person">
          <div className="member-pro-avatar">
            {fullName(member).charAt(0).toUpperCase() || "T"}
          </div>

          <div>
            <strong>{fullName(member)}</strong>
            <span>{member.email || t("manager.accounts.status.noAccount")}</span>
            <small>ID: {member.person_id || member.account_id}</small>
          </div>
        </div>
      </td>

      <td data-label={t("manager.accounts.form.placeholderGeneration") + " / " + t("manager.accounts.form.branch")}>
        <div className="member-pro-meta">
          <strong>{t("manager.accounts.form.placeholderGeneration")} {member.generation || "?"}</strong>
          <span>{t("manager.accounts.form.branch")} {member.branch || t("manager.accounts.form.noInfo")}</span>
        </div>
      </td>

      <td data-label={t("common.status.title")}>
        <div className="member-pro-status-stack">
          <span className={`member-pro-pill ${member.status || "unknown"}`}>
            {getStatusLabel(member.status, t)}
          </span>
          <span className="member-pro-soft-pill">
            {getGenderLabel(member.gender, t)} · {getLivingLabel(member, t)}
          </span>
        </div>
      </td>

      <td data-label={t("common.hometown")}>
        <div className="member-pro-hometown">
          {member.hometown || t("manager.accounts.form.noInfo")}
        </div>
      </td>

      <td data-label={t("common.actions")}>
        <div className="member-pro-actions">
          {member.account_id ? openEdit && (
            <button
              className="mgr-btnGhost"
              type="button"
              onClick={() => openEdit(member.account_id)}
            >
              {t("common.edit")}
            </button>
          ) : (
            <span className="member-pro-no-account">{t("manager.accounts.status.profileOnly")}</span>
          )}
        </div>
      </td>
    </tr>
  );
}

function AccountTable({ t, loading, filteredMembers, editFor }) {
  return (
    <table className="member-pro-table ui-table-cards">
      <thead>
        <tr className="member-pro-table-head">
          <th>{t("common.member")}</th>
          <th>{t("manager.accounts.form.placeholderGeneration")} / {t("manager.accounts.form.branch")}</th>
          <th>{t("common.status.title")}</th>
          <th>{t("common.hometown")}</th>
          <th>{t("common.actions")}</th>
        </tr>
      </thead>

      <tbody className="member-pro-table-body">
        {loading ? (
          <tr><td colSpan={5} className="mgr-empty">{t("common.loading")}</td></tr>
        ) : filteredMembers.length ? (
          filteredMembers.map((member) => (
            <AccountRow
              key={member.account_id || `person-${member.person_id}`}
              t={t}
              member={member}
              openEdit={editFor(member)}
            />
          ))
        ) : (
          <tr><td colSpan={5} className="mgr-empty">{t("manager.accounts.messages.empty")}</td></tr>
        )}
      </tbody>
    </table>
  );
}

export default function AccountList({ t, members, filteredMembers, filters, loading, setRelationOpen, editFor }) {
  return (
    <div className="member-pro-main-panel">
      <div className="member-pro-toolbar">
        <div>
          <h3>{t("manager.accounts.list.title")}</h3>
          <p>
            <Trans
              i18nKey="manager.accounts.list.showing"
              values={{ count: filteredMembers.length, total: members.length }}
              components={{ strong: <strong /> }}
            />
          </p>
        </div>

        <div className="member-pro-toolbar-actions">
          <button
            className="member-pro-btn member-pro-btn-light"
            type="button"
            onClick={() => setRelationOpen((value) => !value)}
          >
            <span className="material-symbols-outlined">account_tree</span>
            {t("manager.accounts.actions.linkRelations")}
          </button>
        </div>
      </div>

      <AccountFilters t={t} filters={filters} />
      <AccountTable t={t} loading={loading} filteredMembers={filteredMembers} editFor={editFor} />
    </div>
  );
}
