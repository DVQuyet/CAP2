import { useEffect, useId } from "react";
import { useTranslation } from "react-i18next";
import VoiceInputButton from "./VoiceInputButton";

const MAX_TEXTAREA_HEIGHT = 120;

function syncTextareaHeight(node) {
  if (!node) return;
  node.style.height = "auto";
  const next = Math.min(node.scrollHeight, MAX_TEXTAREA_HEIGHT);
  node.style.height = `${Math.max(44, next)}px`;
  node.style.overflowY = node.scrollHeight > MAX_TEXTAREA_HEIGHT ? "auto" : "hidden";
}

// Ô nhập nhiều dòng tự giãn: Enter gửi, Shift+Enter xuống dòng; tránh bị bàn phím ảo che trên điện thoại.
export default function ChatComposer({
  inputRef,
  value,
  onChange,
  onSend,
  onTranscript,
  ready,
  loading,
  isOnline,
}) {
  const { t } = useTranslation();
  const hintId = useId();

  useEffect(() => {
    syncTextareaHeight(inputRef.current);
  }, [inputRef, value]);

  const handleKeyDown = (event) => {
    if (event.key !== "Enter" || event.shiftKey) return;
    if (event.nativeEvent?.isComposing || event.keyCode === 229) return;
    event.preventDefault();
    onSend();
  };

  const handleFocus = () => {
    if (window.matchMedia?.("(max-width: 480px)").matches) {
      window.setTimeout(() => {
        inputRef.current?.scrollIntoView?.({ block: "nearest" });
      }, 150);
    }
  };

  const placeholder = !isOnline ? t("aiChat.offlinePlaceholder") : t("aiChat.placeholder");

  return (
    <form
      className="ai-chat-input"
      onSubmit={(event) => {
        event.preventDefault();
        onSend();
      }}
    >
      <div className="ai-composer-row">
        <VoiceInputButton disabled={!ready || loading || !isOnline} onTranscript={onTranscript} />
        <textarea
          ref={inputRef}
          rows={1}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          onKeyDown={handleKeyDown}
          onFocus={handleFocus}
          placeholder={placeholder}
          aria-label={t("aiChat.placeholder")}
          aria-describedby={hintId}
          autoComplete="off"
          enterKeyHint="send"
          disabled={!ready}
        />
        <button
          type="submit"
          className="ui-btn ui-btn--primary ui-btn--icon ai-send-btn"
          disabled={!value.trim() || !ready || loading}
          aria-label={t("aiChat.send")}
          title={t("aiChat.send")}
        >
          <span className="material-symbols-outlined" aria-hidden="true">send</span>
        </button>
      </div>
      <small id={hintId} className="ai-composer-hint">
        {t("aiChat.composerHint")}
      </small>
    </form>
  );
}
