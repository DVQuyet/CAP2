import { useTranslation } from "react-i18next";

export default function TypingIndicator() {
  const { t } = useTranslation();
  return (
    <div className="ai-typing" role="status" aria-live="polite" aria-label={t("aiChat.typing")}>
      <div className="ai-typing-head"><span className="material-symbols-outlined" aria-hidden="true">auto_awesome</span><span>{t("aiChat.typing")}</span></div>
      <span className="ui-skeleton" /><span className="ui-skeleton" /><span className="ui-skeleton" />
    </div>
  );
}
