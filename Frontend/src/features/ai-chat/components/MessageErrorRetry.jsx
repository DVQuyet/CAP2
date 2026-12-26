import { useTranslation } from "react-i18next";

const HEAD_BY_KIND = {
  offline: { icon: "wifi_off", titleKey: "aiChat.offlineErrorTitle" },
  limited: { icon: "hourglass_top", titleKey: "aiChat.limitedErrorTitle" },
  server: { icon: "error_outline", titleKey: "aiChat.errorTitle" },
};

// Đầu báo lỗi / mất mạng và nút Thử lại trong bong bóng trợ lý.
export function MessageErrorHead({ errorKind }) {
  const { t } = useTranslation();
  const head = HEAD_BY_KIND[errorKind] || HEAD_BY_KIND.server;
  return (
    <div className="ai-error-head" role="alert">
      <span className="material-symbols-outlined" aria-hidden="true">{head.icon}</span>
      <strong>{t(head.titleKey)}</strong>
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
