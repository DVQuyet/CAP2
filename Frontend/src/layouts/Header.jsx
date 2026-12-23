import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { useTranslation } from "react-i18next";
import LanguageToggle from "../shared/components/LanguageToggle";
import "./Header.css";

const navItems = [
  { labelKey: "layout.about", to: "/#ve-chung-toi" },
  { labelKey: "layout.features", to: "/tinh-nang" },
  { labelKey: "layout.benefits", to: "/loi-ich" },
  { labelKey: "layout.news", to: "/tin-tuc" },
  { labelKey: "layout.guide", to: "/huong-dan" },
];

const DASHBOARD_PATHS = { admin: "/dashboard", manager: "/manager/dashboard", member: "/user/dashboard" };

function useScrolled() {
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const update = () => setScrolled(window.scrollY > 8);
    update();
    window.addEventListener("scroll", update, { passive: true });
    return () => window.removeEventListener("scroll", update);
  }, []);
  return scrolled;
}

// Bảng menu trên điện thoại/máy tính bảng: đóng bằng Esc (trả focus về nút), chạm ra ngoài, hoặc khi focus rời header.
function useMenuPanel() {
  const [open, setOpen] = useState(false);
  const headerRef = useRef(null);
  const buttonRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const onKeyDown = (event) => {
      if (event.key !== "Escape") return;
      setOpen(false);
      buttonRef.current?.focus();
    };
    const onOutside = (event) => {
      if (!headerRef.current?.contains(event.target)) setOpen(false);
    };
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("pointerdown", onOutside);
    document.addEventListener("focusin", onOutside);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("pointerdown", onOutside);
      document.removeEventListener("focusin", onOutside);
    };
  }, [open]);

  return { open, setOpen, headerRef, buttonRef };
}

function AccountActions({ isLoggedIn, currentUsername, currentUser, onLogout, onOpenLogin, onOpenRegister }) {
  const { t } = useTranslation();
  if (!isLoggedIn) {
    return (
      <>
        <button type="button" className="nav-btn nav-btn-register" onClick={onOpenRegister}>{t("common.register")}</button>
        <button type="button" className="nav-btn nav-btn-login" onClick={onOpenLogin}>{t("common.login")}</button>
      </>
    );
  }
  return (
    <>
      <Link to={DASHBOARD_PATHS[currentUser?.role_name] || "/"} className="nav-dashboard-link">
        <span className="material-symbols-outlined" aria-hidden="true">dashboard</span>
        {t("common.dashboard")}
      </Link>
      <span className="auth-user">{t("layout.hello", { name: currentUsername })}</span>
      <button type="button" onClick={onLogout} className="nav-btn nav-btn-logout">{t("common.logout")}</button>
    </>
  );
}

export default function Header(props) {
  const { t } = useTranslation();
  const { pathname } = useLocation();
  const scrolled = useScrolled();
  const { open, setOpen, headerRef, buttonRef } = useMenuPanel();

  // Chỉ trong suốt khi đứng ở đầu trang chủ (nền tối của ảnh bìa); còn lại luôn có nền đặc.
  const solid = scrolled || open || pathname !== "/";
  const closeOnPick = (event) => {
    if (event.target.closest("a, .nav-btn")) setOpen(false);
  };

  return (
    <header ref={headerRef} className={`site-header${solid ? " is-solid" : ""}${open ? " is-open" : ""}`}>
      <div className="header-top">
        <Link to="/" className="brand" aria-label={t("layout.homeAria")} onClick={() => setOpen(false)}>
          <img src="/logo-giaphaviet.png" alt={t("layout.brand")} className="brand-logo" />
        </Link>
        <div className="header-tools">
          <LanguageToggle className="header-tool" showIcon={false} />
          <button
            ref={buttonRef}
            type="button"
            className="header-tool header-menu-toggle"
            aria-label={t("layout.nav.menuButton")}
            aria-expanded={open}
            aria-controls="site-menu"
            onClick={() => setOpen((value) => !value)}
          >
            <span className="material-symbols-outlined" aria-hidden="true">{open ? "close" : "menu"}</span>
          </button>
        </div>
      </div>

      <nav id="site-menu" className="main-nav" aria-label={t("layout.nav.label")} onClick={closeOnPick}>
        <div className="main-nav-links">
          {navItems.map((item) => (
            <Link key={item.labelKey} to={item.to}>{t(item.labelKey)}</Link>
          ))}
        </div>
        <div className="main-nav-auth">
          <LanguageToggle className="nav-language-toggle" showIcon={false} />
          <AccountActions {...props} />
        </div>
      </nav>
    </header>
  );
}
