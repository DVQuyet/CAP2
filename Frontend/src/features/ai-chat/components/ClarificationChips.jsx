import { useTranslation } from "react-i18next";
import { getChoiceLabel } from "../model/chatMessage.js";

// Chip hỏi lại (trùng tên, từ mơ hồ): bấm là gửi lựa chọn (clarificationChoice) như trước; hint là năm sinh, đời...
// active = câu hỏi lại vẫn đang chờ. Hội thoại đã đi tiếp thì máy chủ không còn nhớ câu chờ, nên khóa nút và đánh dấu người đã chọn.
export default function ClarificationChips({ options, active = true, answeredText = "", onPick }) {
  const { t } = useTranslation();
  if (!options.length) return null;

  return (
    <div className="ai-clarify" role="group" aria-label={t("aiChat.clarifyLabel")}>
      {options.map((option) => {
        let hint = option.hint;
        if (!hint && option.showGeneration) {
          hint = option.generation ? t("aiChat.generation", { n: option.generation }) : t("aiChat.generationUnknown");
        }
        const picked = !active && answeredText === t("aiChat.pickLabel", { label: getChoiceLabel(option.raw, t) });
        return (
          <button key={option.id} type="button" className="ui-chip ui-chip--block" disabled={!active} aria-pressed={active ? undefined : picked} onClick={() => onPick?.(option.raw)}>
            <span className="ui-chip__label">{option.label}</span>
            {hint ? <span className="ui-chip__hint">{hint}</span> : null}
          </button>
        );
      })}
    </div>
  );
}
