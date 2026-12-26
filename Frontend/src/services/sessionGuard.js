import i18n from "../i18n/i18n";
import { getAuthToken, logout } from "../shared/utils/auth";
import { notify } from "../shared/utils/toast";
import { buildLoginRedirect, shouldRedirectToLogin } from "../shared/utils/sessionExpiry";

let handled = false;

// Xóa phiên, báo một lần và chuyển về /login?redirect=<trang hiện tại>.
export function expireSession() {
  if (handled || typeof window === "undefined") return;
  handled = true;
  logout();
  notify(i18n.t("auth.sessionExpired"), "info");
  window.location.assign(buildLoginRedirect(window.location.pathname, window.location.search));
}

function readHeader(init, input, name) {
  const headers = init?.headers || input?.headers;
  if (!headers) return null;
  if (typeof headers.get === "function") return headers.get(name);
  const key = Object.keys(headers).find((k) => k.toLowerCase() === name.toLowerCase());
  return key ? headers[key] : null;
}

// Bọc window.fetch: mọi response 401 / 403 TOKEN_INVALID của request có gửi token đều đưa về đăng nhập.
// ACCOUNT_DISABLED/ACCOUNT_NOT_FOUND chuyển tới /account-disabled; ACCOUNT_PENDING (chờ duyệt) chuyển tới /waiting.
export function installSessionGuard(apiBaseUrl) {
  if (typeof window === "undefined" || window.__sessionGuardInstalled) return;
  window.__sessionGuardInstalled = true;
  const originalFetch = window.fetch.bind(window);
  window.fetch = async (input, init) => {
    const response = await originalFetch(input, init);
    try {
      if (response.ok || handled || (response.status !== 401 && response.status !== 403)) return response;
      const url = typeof input === "string" ? input : input?.url || "";
      const isApi = url.startsWith("/") || (apiBaseUrl && url.startsWith(apiBaseUrl));
      if (!isApi) return response;
      const sentToken = String(readHeader(init, input, "Authorization") || "").replace(/^Bearer /i, "");
      const hadToken = Boolean(sentToken);
      const data = await response.clone().json().catch(() => ({}));
      // Request của phiên trước trả lời sau khi đã đăng nhập phiên khác: không đăng xuất phiên hiện hành.
      const currentToken = getAuthToken();
      if (hadToken && currentToken && currentToken !== sentToken) return response;
      const code = data?.code || null;
      const blocked = { ACCOUNT_DISABLED: "/account-disabled", ACCOUNT_NOT_FOUND: "/account-disabled", ACCOUNT_PENDING: "/waiting" }[code];
      if (hadToken && blocked && !/\/api\/auth\//.test(url)) {
        handled = true;
        logout();
        if (window.location.pathname !== blocked) window.location.assign(blocked);
        return response;
      }
      if (shouldRedirectToLogin({ status: response.status, data, hadToken, url, pathname: window.location.pathname })) {
        expireSession();
      }
    } catch {
      // không để lỗi của guard làm hỏng request
    }
    return response;
  };
}
