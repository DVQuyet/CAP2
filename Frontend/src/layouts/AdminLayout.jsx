import { Link, Outlet, Navigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { getStoredUser, logout, isAuthenticated } from "../shared/utils/auth";
import { useResponsiveSidebar } from "../shared/hooks/useResponsiveSidebar";
import LanguageToggle from "../shared/components/LanguageToggle";
import "./PortalChrome.css";
import "./PortalShell.css";
import "./AdminLayout.css";
import AdminClock from "./AdminClock";
import PortalNav, { PortalMenuButton } from "./PortalNav";
import { ADMIN_MENU } from "./portalMenus";
import { useDocumentTitle } from "./useDocumentTitle";

export default function AdminLayout() {
  const { t } = useTranslation();
  const [sidebarOpen, setSidebarOpen] = useResponsiveSidebar(true);
  useDocumentTitle(ADMIN_MENU);

  const currentUser = getStoredUser();
  if (!isAuthenticated()) {
    return <Navigate to="/" replace />;
  }

  const handleLogout = () => {
    logout();
    window.location.href = "/";
  };

  return (
    <div className={`admin-portal-container ${sidebarOpen ? "" : "sidebar-collapsed"}`}>
      <aside className="admin-sidebar portal-chrome">
        <button
          type="button"
          className="sidebar-toggle"
          onClick={() => setSidebarOpen((v) => !v)}
          title={sidebarOpen ? t("layout.collapse") : t("layout.expand")} aria-label={sidebarOpen ? t("layout.collapse") : t("layout.expand")}
        >
          <span className="material-symbols-outlined">{sidebarOpen ? "chevron_left" : "chevron_right"}</span>
        </button>

        <div className="sidebar-header">
          <Link to="/" className="sidebar-brand">
            <img src={sidebarOpen ? "/logo-giaphaviet.png" : "/logo.png"} alt={t("layout.brand")} />
          </Link>
        </div>

        <div className="sidebar-user-section">
          <div className="admin-avatar-wrapper">
            <span className="material-symbols-outlined">shield_person</span>
          </div>
          <div className="user-details">
            <strong>{currentUser?.name || currentUser?.display_name || "Admin"}</strong>
            <span className="admin-badge-chip">{t("layout.systemAdmin")}</span>
          </div>
        </div>

        <PortalNav groups={ADMIN_MENU} label={t("layout.nav.label")} open={sidebarOpen} setOpen={setSidebarOpen} />

        <div className="sidebar-footer">
          <button type="button" onClick={handleLogout} className="logout-btn portal-action" aria-label={t("common.logout")} title={sidebarOpen ? undefined : t("common.logout")}>
            <span className="material-symbols-outlined" aria-hidden="true">logout</span>
            <span>{t("common.logout")}</span>
          </button>
        </div>
      </aside>
      {sidebarOpen ? (
        <button
          type="button"
          className="portal-sidebar-backdrop"
          aria-label={t("layout.collapse")}
          onClick={() => setSidebarOpen(false)}
        />
      ) : null}

      <main className="admin-main-content">
        <header className="admin-top-header portal-chrome">
          <PortalMenuButton open={sidebarOpen} onOpen={() => setSidebarOpen(true)} />
          <div className="header-context">
            <h1>{t("layout.adminTitle")}</h1>
            <AdminClock />
          </div>
          <div className="admin-header-utils">
            <LanguageToggle className="admin-util-btn portal-action" />
          </div>
        </header>

        <div className="admin-view-body">
          <Outlet />
        </div>
      </main>
    </div>
  );
}
