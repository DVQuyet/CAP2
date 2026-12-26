import { useTranslation } from "react-i18next";

export default function ClanInfoModal({ clan, info, people, families, children }) {
  const { t } = useTranslation();
  const {
    clanForm, clanSaving, clanMessage, clanError, isClanFormDirty, closeClanInfo, requestClose, backdropProps,
    handleClanFormChange, saveClanInfo,
  } = info;
  return (
    <div className="clan-info-modalOverlay" role="dialog" aria-modal="true" {...backdropProps(closeClanInfo, isClanFormDirty)}>
      <form className="clan-info-modal" onSubmit={saveClanInfo} onMouseDown={(event) => event.stopPropagation()}>
        <div className="clan-info-modalHead">
          <div>
            <span>{t("tree.page.clanInfo")}</span>
            <h2>{clan?.clan_name || t("tree.page.clanFallback")}</h2>
            <p>{t("tree.page.managerClanInfoHelp")}</p>
          </div>
          <button className="clan-info-close" type="button" onClick={() => requestClose(closeClanInfo, isClanFormDirty)} aria-label={t("common.close")}>
            ×
          </button>
        </div>

        {clanError ? <div className="manager-inline-error">{clanError}</div> : null}
        {clanMessage ? <div className="manager-inline-success">{clanMessage}</div> : null}

        <label className="clan-info-field">
          <span>{t("tree.page.clanName")}</span>
          <input value={clanForm.clan_name} maxLength={200} onChange={(event) => handleClanFormChange("clan_name", event.target.value)} placeholder={t("tree.page.clanNamePlaceholder")} />
        </label>
        <label className="clan-info-field">
          <span>{t("tree.page.clanHistory")}</span>
          <textarea value={clanForm.history} onChange={(event) => handleClanFormChange("history", event.target.value)} rows={6} placeholder={t("tree.page.clanHistoryPlaceholder")} />
        </label>
        <label className="clan-info-field">
          <span>{t("tree.page.clanHallAddress")}</span>
          <textarea value={clanForm.hall_address} onChange={(event) => handleClanFormChange("hall_address", event.target.value)} rows={3} placeholder={t("tree.page.clanHallAddressPlaceholder")} />
        </label>

        <div className="clan-info-metaGrid clan-info-metaGrid--four">
          <div><strong>{clan?.id ?? clan?.clan_id ?? "-"}</strong><span>{t("tree.page.clanId")}</span></div>
          <div><strong>{people.length}</strong><span>{t("tree.page.members")}</span></div>
          <div><strong>{families.length}</strong><span>{t("tree.page.families")}</span></div>
          <div><strong>{children.length}</strong><span>{t("tree.page.childLinks")}</span></div>
        </div>

        <div className="clan-info-actions">
          <button className="mgr-btnGhost" type="button" onClick={() => requestClose(closeClanInfo, isClanFormDirty)}>{t("common.close")}</button>
          <button className="mgr-btnPrimary" type="submit" disabled={clanSaving}>{clanSaving ? t("tree.page.saving") : t("tree.page.saveClanInfo")}</button>
        </div>
      </form>
    </div>
  );
}
