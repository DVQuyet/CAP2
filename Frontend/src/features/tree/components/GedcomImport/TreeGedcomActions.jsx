import { useState } from "react";
import { useTranslation } from "react-i18next";
import { getCurrentUser } from "../../../../shared/utils/auth";
import { friendlyErrorMessage } from "../../../../shared/utils/friendlyError";
import { notify } from "../../../../shared/utils/toast";
import { downloadTreeGedcom } from "../../api";
import GedcomImportDialog from "./GedcomImportDialog";

export default function TreeGedcomActions({ clan, people, loading, onImported }) {
  const { t } = useTranslation();
  const [exporting, setExporting] = useState(false);
  const [destination, setDestination] = useState(null);
  const role = getCurrentUser()?.role_name;
  const clanId = clan?.id ?? clan?.clan_id;
  const canImport = role === "manager" || role === "admin";

  async function exportGedcom() {
    if (exporting) return;
    setExporting(true);
    try {
      const { blob, filename } = await downloadTreeGedcom();
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch (error) {
      notify(friendlyErrorMessage(error, t));
    } finally {
      setExporting(false);
    }
  }

  function openImport() {
    if (!loading && clanId) {
      setDestination({ clanId: role === "admin" ? clanId : undefined, clanName: clan?.clan_name || t("tree.title") });
    }
  }

  return (
    <>
      {canImport && (
        <button className="mgr-btnGhost tree-headAction" type="button" aria-disabled={loading || !clanId} onClick={openImport}>
          {t("tree.gedcomImport.title")}
        </button>
      )}
      <button className="mgr-btnGhost tree-headAction" type="button" onClick={exportGedcom} disabled={exporting || loading} title={t("tree.page.gedcomHint")}>
        {exporting ? t("common.loading") : t("tree.page.exportGedcom")}
      </button>
      {destination && <GedcomImportDialog {...destination} people={people} onClose={() => setDestination(null)} onImported={onImported} />}
    </>
  );
}
