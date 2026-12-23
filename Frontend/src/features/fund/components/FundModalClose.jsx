import { useTranslation } from "react-i18next";

export default function FundModalClose({ onClose }) {
  const { t } = useTranslation();
  return (
    <button type="button" className="fund-modal-close" aria-label={t("common.close")} onClick={onClose}>
      &times;
    </button>
  );
}
