import { useTranslation } from "react-i18next";

// Đầu báo lỗi / mất mạng và nút Thử lại trong bong bóng trợ lý.
export function MessageErrorHead({ errorKind }) {
  const { t } = useTranslation();
  const isOffline = errorKind === "offline";
  return (
    <div className="ai-error-head" role="alert">
      <span className="material-symbols-outlined" aria-hidden="true">{isOffline ? "wifi_off" : "error_outline"}</span>
      <strong>{t(isOffline ? "aiChat.offlineErrorTitle" : "aiChat.errorTitle")}</strong>
    </div>
  );
}

export function MessageRetryAction({ message, onRetry, disabled = false }) {
  const { t } = useTranslation();
  if (!message?.retryText) return null;
  return (
    <button
      type="button"
      className="ui-btn ui-btn--secondary ui-btn--sm ai-retry-btn"
      disabled={disabled}
      onClick={() => onRetry?.(message.retryText, message.retryExtra, message.id)}
    >
      <span className="material-symbols-outlined" aria-hidden="true">refresh</span>
      {t("aiChat.retry")}
    </button>
  );
}
