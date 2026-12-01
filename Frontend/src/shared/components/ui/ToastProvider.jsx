import { useCallback, useEffect, useMemo, useReducer, useRef } from "react";
import { useTranslation } from "react-i18next";
import IconButton from "./IconButton";
import Button from "./Button";
import { ToastContext } from "./toastContext";
import { splitByRole, toastReducer } from "./toastState";
import { cx, toastDuration, toastRole } from "./uiUtils";

const ICONS = { info: "info", success: "check_circle", warning: "warning", error: "error" };

// Một toast. Rê chuột hoặc focus trong toast thì tạm dừng đếm giờ.
function ToastItem({ toast, onDismiss }) {
  const { t } = useTranslation();
  const timer = useRef(null);
  const ms = toastDuration(toast);

  const stop = useCallback(() => clearTimeout(timer.current), []);
  const start = useCallback(() => {
    clearTimeout(timer.current);
    if (ms > 0) timer.current = setTimeout(() => onDismiss(toast.id), ms);
  }, [ms, onDismiss, toast.id]);

  useEffect(() => {
    start();
    return stop;
  }, [start, stop]);

  const runAction = () => {
    toast.action.onClick?.();
    if (toast.action.keepOpen !== true) onDismiss(toast.id);
  };

  return (
    <div className={cx("ui-toast", `ui-toast--${toast.tone}`)} onMouseEnter={stop} onMouseLeave={start} onFocus={stop} onBlur={start}>
      <span className="ui-toast__icon material-symbols-outlined" aria-hidden="true">{toast.busy ? "progress_activity" : ICONS[toast.tone]}</span>
      <p className="ui-toast__message">{toast.message}</p>
      {toast.action ? (
        <Button size="sm" variant="ghost" className="ui-toast__action" onClick={runAction} busy={toast.action.busy}>
          {toast.action.label}
        </Button>
      ) : null}
      <IconButton icon="close" size="sm" label={t("ui.toast.dismiss")} className="ui-toast__close" onClick={() => onDismiss(toast.id)} />
    </div>
  );
}

// Đặt một lần ở gốc ứng dụng. Hai vùng live luôn có mặt trong DOM trước khi phát thông báo.
export default function ToastProvider({ children }) {
  const { t } = useTranslation();
  const [toasts, dispatch] = useReducer(toastReducer, []);
  const counter = useRef(0);

  const dismiss = useCallback((id) => dispatch({ type: "dismiss", id }), []);
  const api = useMemo(() => {
    const show = (tone) => (message, options = {}) => {
      counter.current += 1;
      const id = options.id ?? `toast-${counter.current}`;
      dispatch({ type: "add", toast: { id, tone, message, action: null, busy: false, duration: undefined, ...options } });
      return id;
    };
    return {
      info: show("info"),
      success: show("success"),
      warning: show("warning"),
      error: show("error"),
      update: (id, patch) => dispatch({ type: "update", id, patch }),
      dismiss,
      clear: () => dispatch({ type: "clear" }),
    };
  }, [dismiss]);

  const { alerts, statuses } = splitByRole(toasts);
  return (
    <ToastContext.Provider value={api}>
      {children}
      <div className="ui-toast-region" aria-label={t("ui.toast.region")}>
        <div role={toastRole("info")} aria-live="polite" className="ui-toast-list">
          {statuses.map((toast) => <ToastItem key={toast.id} toast={toast} onDismiss={dismiss} />)}
        </div>
        <div role={toastRole("error")} className="ui-toast-list">
          {alerts.map((toast) => <ToastItem key={toast.id} toast={toast} onDismiss={dismiss} />)}
        </div>
      </div>
    </ToastContext.Provider>
  );
}
