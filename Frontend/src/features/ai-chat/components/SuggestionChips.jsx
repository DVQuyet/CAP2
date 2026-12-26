import { useTranslation } from "react-i18next";

export default function SuggestionChips({ suggestions = [], onPick, disabled = false }) {
  const { t } = useTranslation();
  if (!suggestions.length) return null;

  return (
    <div className="ai-suggestion-wrap">
      <div className="ai-suggestion-chips" role="group" aria-label={t("aiChat.suggestionsLabel")}>
        {suggestions.map((item) => (
          <button key={item.id || item.text} type="button" className="ui-chip ai-suggestion-chip" disabled={disabled} onClick={() => onPick?.(item.ask || item.text)}>
            {item.intent_hint === "create_event_draft" ? (
              <span className="material-symbols-outlined ui-chip__icon" aria-hidden="true">calendar_month</span>
            ) : null}
            <span className="ui-chip__label">{item.text}</span>
            {item.hint ? <span className="ui-chip__hint">{item.hint}</span> : null}
          </button>
        ))}
      </div>
    </div>
  );
}
