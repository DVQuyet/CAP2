// Trang xem thử bộ ui-* (K3): mọi thành phần ở mọi trạng thái, không cần backend hay đăng nhập.
// Chạy `npx vite --port 5199` rồi mở /dev/ui-preview.html
// Tham số: ?section=all|buttons|fields|chips|nav|toast|modal|confirm, ?lang=en, ?frame=390 (vẽ trong iframe 390px để chụp màn hẹp).
// Không được import từ app chính nên không nằm trong bản build.
/* eslint-disable react-refresh/only-export-components -- trang dev là điểm vào, không export gì nên fast refresh không áp dụng */
import React from "react";
import ReactDOM from "react-dom/client";
import "../styles/tokens.css";
import "../styles/ui/index.css";
import "../index.css";
import "../styles/a11y.css";
import "./UiPreview.css";
import { i18nReady } from "../i18n/i18n";
import { LanguageProvider } from "../i18n/LanguageContext";
import ConfirmProvider from "../shared/components/ConfirmProvider";
import ToastProvider from "../shared/components/ui/ToastProvider";
import { ButtonsSection, ChipsSection, FieldsSection, ModalSection, NavSection, ToastSection } from "./UiPreviewSections";

const params = new URLSearchParams(window.location.search);
const SECTIONS = ["all", "buttons", "fields", "chips", "nav", "toast", "modal", "confirm"];
const section = SECTIONS.includes(params.get("section")) ? params.get("section") : "all";

function Body() {
  const show = (name) => section === "all" || section === name;
  return (
    <main className="pv-page">
      <h1 className="pv-h1">Bộ điều khiển ui-* · xem thử</h1>
      <p className="pv-note">Nền giấy kem, nâu đỏ, vàng đồng. Màu chỉ lấy từ styles/tokens.css. Rê / nhấn / focus được ép bằng class để chụp ảnh.</p>
      {show("buttons") ? <ButtonsSection /> : null}
      {show("fields") ? <FieldsSection /> : null}
      {show("chips") ? <ChipsSection /> : null}
      {show("nav") ? <NavSection /> : null}
      {section === "toast" ? <ToastSection /> : null}
      {section === "modal" || section === "confirm" ? <ModalSection kind={section} /> : null}
    </main>
  );
}

function Preview() {
  return (
    <LanguageProvider>
      <ToastProvider>
        <ConfirmProvider>
          <Body />
        </ConfirmProvider>
      </ToastProvider>
    </LanguageProvider>
  );
}

// ?frame=390: vẽ trong iframe đúng 390px vì Chrome headless không cho cửa sổ hẹp hơn ~500px (như chat-preview).
function Framed({ width }) {
  const inner = new URLSearchParams(window.location.search);
  inner.delete("frame");
  return <iframe title="ui" src={`${window.location.pathname}?${inner.toString()}`} style={{ display: "block", width, height: 844, border: 0 }} />;
}

const frameWidth = Number(params.get("frame")) || 0;
const render = () => ReactDOM.createRoot(document.getElementById("root")).render(
  frameWidth ? <Framed width={frameWidth} /> : <Preview />,
);
if (frameWidth) {
  document.body.style.margin = "0";
  render();
} else {
  i18nReady.then(render, render);
}
