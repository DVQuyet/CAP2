import { useTranslation } from "react-i18next";
import PersonContextSelector from "./PersonContextSelector";

// Các băng thông báo trạng thái trong cửa sổ chat: mất mạng, xác nhận xóa, tải/lỗi ngữ cảnh (có thử lại).
export default function ChatStatusBanners({
  isOnline,
  hasFailedRetry,
  onRetryLast,
  confirmClear,
  clearing,
  clearError,
  onConfirmClear,
  onCancelClear,
  contextLoading,
  contextError,
  onRetryContext,
  needsPersonSelection,
  ready,
  people,
  peopleLoading,
  onBindPerson,
}) {
  const { t } = useTranslation();

  return (
    <div className="ai-chat-banners">
      {!isOnline ? (
        <div className="ai-notice is-offline" role="alert">
          <span className="material-symbols-outlined" aria-hidden="true">wifi_off</span>
          <span>{t("aiChat.offlineBanner")}</span>
          {hasFailedRetry && onRetryLast ? (
            <button type="button" className="ui-btn ui-btn--secondary ui-btn--sm" onClick={onRetryLast}>
              <span className="material-symbols-outlined" aria-hidden="true">refresh</span>
              {t("aiChat.retry")}
            </button>
          ) : null}
        </div>
      ) : null}
      {confirmClear ? (
        <div className="ai-notice is-warning" role="alert">
          <span>{t("aiChat.clearHistoryConfirm")}</span>
          <button type="button" className="ui-btn ui-btn--danger ui-btn--sm" onClick={onConfirmClear} disabled={clearing} aria-busy={clearing}>
            {t("aiChat.clearHistoryYes")}
          </button>
          <button type="button" className="ui-btn ui-btn--secondary ui-btn--sm" onClick={onCancelClear} disabled={clearing}>
            {t("aiChat.clearHistoryNo")}
          </button>
          {clearError ? <small className="ai-feedback-note is-error">{clearError}</small> : null}
        </div>
      ) : null}
      {contextLoading ? (
        <div className="ai-empty-state is-loading" role="status" aria-busy="true">
          <span className="material-symbols-outlined" aria-hidden="true">progress_activity</span>
          <span>{t("aiChat.loadingContext")}</span>
        </div>
      ) : null}
      {!contextLoading && contextError ? (
        <div className="ai-empty-state is-error" role="alert">
          <div className="ai-empty-error-row">
            <span className="material-symbols-outlined" aria-hidden="true">error_outline</span>
            <span>{contextError}</span>
          </div>
          {onRetryContext ? (
            <button type="button" className="ui-btn ui-btn--secondary ui-btn--sm ai-retry-btn" onClick={onRetryContext}>
              <span className="material-symbols-outlined" aria-hidden="true">refresh</span>
              {t("aiChat.retry")}
            </button>
          ) : null}
        </div>
      ) : null}
      {!contextLoading && needsPersonSelection ? (
        <PersonContextSelector people={people} loading={peopleLoading} error={contextError} onSelect={onBindPerson} />
      ) : null}
      {!contextLoading && !contextError && !ready ? (
        <div className="ai-empty-state">{t("aiChat.contextMissing")}</div>
      ) : null}
    </div>
  );
}
