import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import App from "./App";
import LandingIconFont from "./LandingIconFont";
import "../styles/tokens.css";
import "../styles/ui/index.css";
import "../index.css";
import "../styles/a11y.css";
import { i18nReady } from "../i18n/i18n";

// Chạy dev ở máy: nếu còn service worker/caches của bản build (PWA) trên localhost thì gỡ và tải lại,
// để localhost luôn hiện code đang sửa thay vì bản build cũ (vốn gọi backend thật).
if (import.meta.env.DEV && typeof navigator !== "undefined" && "serviceWorker" in navigator) {
  navigator.serviceWorker.getRegistrations()
    .then(async (registrations) => {
      if (!registrations.length) return;
      await Promise.all(registrations.map((registration) => registration.unregister()));
      if (typeof caches !== "undefined") {
        const keys = await caches.keys();
        await Promise.all(keys.map((key) => caches.delete(key)));
      }
      window.location.reload();
    })
    .catch(() => {});
}

const renderApp = () => ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <BrowserRouter>
      <App />
      <LandingIconFont />
    </BrowserRouter>
  </React.StrictMode>
);

// Chờ bản dịch của ngôn ngữ hiện tại tải xong rồi mới render (tránh nháy khóa dịch).
i18nReady.then(renderApp, renderApp);
