import { useTranslation } from "react-i18next";
import { formatDateTimeVN } from "../../../shared/utils/dateFormat";

function KeyList({ items, emptyText, onCopy }) {
  const { t } = useTranslation();
  const formatDateTime = (value) => (value ? formatDateTimeVN(value) : t("tree.page.keyDefaultExpiry"));
  return items.length === 0 ? (
    <div className="tree-key-empty">{emptyText}</div>
  ) : (
    <div className="tree-key-list">
      {items.map((item) => (
        <div className="tree-key-row" key={item.id || `${item.member_account_id}-${item.created_at}-${item.key}`}>
          <div className="tree-key-row-main">
            <strong>{item.member_name || t("tree.page.memberFallback")}</strong>
            <span>{t("tree.page.keyCreatedAt", { value: formatDateTime(item.created_at) })}</span>
            <span>{t("tree.page.keyExpiresAt", { value: formatDateTime(item.expires_at) })}</span>
          </div>
          <code>{item.key || t("tree.page.hiddenOldKey")}</code>
          {item.key ? (
            <button className="mgr-btnGhost" type="button" onClick={() => onCopy(item.key)}>
              {t("tree.page.copy")}
            </button>
          ) : null}
        </div>
      ))}
    </div>
  );
}

export function TemporaryKeyPanel({ treeKeys, onClose }) {
  const { t } = useTranslation();
  const {
    memberSearch, setMemberSearch, keySaving, keyErrorText, activeKeys, activeKeysLoading, loadActiveKeys, editableMembers,
    filteredEditableMembers, selectedMemberAccountIds, selectedCount, formatPersonName, toggleMemberSelection,
    selectFilteredMembers, clearSelectedMembers, handleGenerateKey, copyKey,
  } = treeKeys;
  return (
    <div className="panel-card tree-key-panel tree-key-panel--compact">
      <div className="panel-header">
        <div>
          <h2>{t("tree.page.temporaryEditKey")}</h2>
          <span>{t("tree.page.temporaryEditKeyHelp")}</span>
        </div>
        <button className="tree-key-close" type="button" onClick={onClose} title={t("common.close")} aria-label={t("common.close")}>
          <span className="material-symbols-outlined" aria-hidden="true">close</span>
        </button>
      </div>

      <div className="tree-key-bulk">
        <label className="tree-key-field">
          <span>{t("tree.page.searchMemberByName")}</span>
          <input
            className="mgr-field"
            value={memberSearch}
            onChange={(event) => setMemberSearch(event.target.value)}
            placeholder={t("tree.page.searchMemberPlaceholder")}
            disabled={keySaving || !editableMembers.length}
          />
        </label>

        <div className="tree-key-toolbar">
          <span>{t("tree.page.selectedMembers", { count: selectedCount })}</span>
          <button className="mgr-btnGhost" type="button" onClick={selectFilteredMembers} disabled={keySaving || !filteredEditableMembers.length}>
            {t("tree.page.selectFiltered")}
          </button>
          <button className="mgr-btnGhost" type="button" onClick={clearSelectedMembers} disabled={keySaving || !selectedCount}>
            {t("tree.page.clearSelection")}
          </button>
          <button className="mgr-btnPrimary" type="button" onClick={handleGenerateKey} disabled={keySaving || !selectedCount}>
            {keySaving ? t("tree.page.generating") : t("tree.page.generateKeys", { count: selectedCount || "" })}
          </button>
        </div>

        <div className="tree-key-member-list">
          {filteredEditableMembers.length === 0 ? (
            <div className="tree-key-empty">{t("tree.page.noMatchingMember")}</div>
          ) : (
            filteredEditableMembers.map((person) => {
              const checked = selectedMemberAccountIds.some((accountId) => Number(accountId) === Number(person.account_id));
              return (
                <label className={`tree-key-member ${checked ? "is-selected" : ""}`} key={person.account_id}>
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleMemberSelection(person.account_id)}
                    disabled={keySaving}
                  />
                  <span>
                    <strong>{formatPersonName(person)}</strong>
                    <small>{person.account_email || person.account_email || t("tree.page.memberFallback")}</small>
                  </span>
                </label>
              );
            })
          )}
        </div>
      </div>

      {keyErrorText ? <div className="manager-inline-error">{keyErrorText}</div> : null}

      <div className="tree-key-active">
        <div className="tree-key-section-head">
          <strong>{t("tree.page.activeKeys")}</strong>
          <button className="mgr-btnGhost" type="button" onClick={loadActiveKeys} disabled={activeKeysLoading}>
            {activeKeysLoading ? t("common.loading") : t("common.reload")}
          </button>
        </div>
        <KeyList items={activeKeys} emptyText={t("tree.page.noActiveKeys")} onCopy={copyKey} />
      </div>
    </div>
  );
}

export function GeneratedKeysModal({ treeKeys }) {
  const { t } = useTranslation();
  const { generatedKeys, setKeyModalOpen, copyGeneratedKeys, activeKeys, activeKeysLoading, loadActiveKeys, copyKey } = treeKeys;
  return (
    <div className="tree-key-modal-overlay" role="dialog" aria-modal="true" onMouseDown={(event) => { if (event.target === event.currentTarget) setKeyModalOpen(false); }}>
      <div className="tree-key-modal">
        <div className="tree-key-modal-head">
          <div>
            <h2>{t("tree.page.generatedKeysTitle")}</h2>
            <span>{t("tree.page.generatedKeysSubtitle", { count: generatedKeys.length })}</span>
          </div>
          <button className="mgr-modalClose" type="button" onClick={() => setKeyModalOpen(false)}>
            ×
          </button>
        </div>
        <div className="tree-key-modal-actions">
          <button className="mgr-btnPrimary" type="button" onClick={copyGeneratedKeys} disabled={!generatedKeys.length}>
            {t("tree.page.copyAllNewKeys")}
          </button>
          <button className="mgr-btnGhost" type="button" onClick={loadActiveKeys} disabled={activeKeysLoading}>
            {activeKeysLoading ? t("common.loading") : t("tree.page.refreshActiveKeys")}
          </button>
        </div>
        <KeyList items={generatedKeys} emptyText={t("tree.page.noNewKeys")} onCopy={copyKey} />
        <div className="tree-key-modal-section">
          <div className="tree-key-section-head">
            <strong>{t("tree.page.activeKeys")}</strong>
            <span>{t("tree.page.newestFirst")}</span>
          </div>
          <KeyList items={activeKeys} emptyText={t("tree.page.noActiveKeys")} onCopy={copyKey} />
        </div>
      </div>
    </div>
  );
}
