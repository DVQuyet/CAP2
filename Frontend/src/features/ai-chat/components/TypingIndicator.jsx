import { useTranslation } from "react-i18next";

export default function TypingIndicator() {
  const { t } = useTranslation(); // Khung chờ khi trợ lý đang trả lời: bong bóng ba dòng ui-skeleton.
  return (
    <div className="ai-typing" role="status" aria-label={t("aiChat.typing")}>
      <span className="ui-skeleton" />
      <span className="ui-skeleton" />
      <span className="ui-skeleton" />
    </div>
  );
}
