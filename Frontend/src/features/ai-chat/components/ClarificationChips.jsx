import { useTranslation } from "react-i18next";
import { getClarificationOptions } from "../model/chatMessage.js";

// Chip hỏi lại (trùng tên, từ mơ hồ): bấm là gửi lựa chọn (clarificationChoice) như trước; hint là năm sinh, đời...
export default function ClarificationChips({ message, onPick }) {
  const { t } = useTranslation();
  const options = getClarificationOptions(message);
  if (!options.length) return null;

  return (
    <div className="ai-clarify" role="group" aria-label={t("aiChat.clarifyLabel")}>
      {options.map((option) => {
        let hint = option.hint;
        if (!hint && option.showGeneration) {
          hint = option.generation ? t("aiChat.generation", { n: option.generation }) : t("aiChat.generationUnknown");
        }
        return (
          <button key={option.id} type="button" className="ui-chip ui-chip--block" onClick={() => onPick?.(option.raw)}>
            <span className="ui-chip__label">{option.label}</span>
            {hint ? <span className="ui-chip__hint">{hint}</span> : null}
          </button>
        );
      })}
    </div>
  );
}
