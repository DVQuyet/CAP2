import { useRef } from "react";
import { NavLink, useLocation } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { isDrawerMode, useDrawerFocus, useNavScroll, useScrolledPast } from "./usePortalNav";
import "./PortalNav.css";

// Menu chung của ba layout: nhóm có tiêu đề, mục đang chọn có aria-current="page" (NavLink tự gắn).
// Ở chế độ ngăn kéo: chọn một mục hoặc bấm Esc thì đóng ngăn kéo (setOpen là setter của useResponsiveSidebar).
export default function PortalNav({ groups, label, open, setOpen }) {
  const { t } = useTranslation();
  const { pathname } = useLocation();
  const navRef = useRef(null);
  useNavScroll(navRef, pathname, open);
  useDrawerFocus(navRef, open, setOpen);

  const closeDrawer = () => {
    if (isDrawerMode()) setOpen(false);
  };

  return (
    <nav ref={navRef} className="portal-nav" aria-label={label}>
      {groups.map((group, index) => {
        const headingId = group.labelKey ? `portal-nav-${group.labelKey.split(".").pop()}` : undefined;
        return (
          <div className="portal-nav-group" key={group.labelKey || `group-${index}`}>
            {group.labelKey ? <p className="portal-nav-heading" id={headingId}>{t(group.labelKey)}</p> : null}
            <ul aria-labelledby={headingId}>
              {group.items.map((item) => (
                <li key={item.path}>
                  <NavLink
                    to={item.path}
                    end={item.end}
                    className={({ isActive }) => `portal-nav-link${isActive ? " is-active" : ""}`}
                    title={open ? undefined : t(item.labelKey)}
                    onClick={closeDrawer}
                  >
                    <span className="material-symbols-outlined" aria-hidden="true">{item.icon}</span>
                    <span className="portal-nav-label">{t(item.labelKey)}</span>
                  </NavLink>
                </li>
              ))}
            </ul>
          </div>
        );
      })}
    </nav>
  );
}

// Nút mở menu trên màn hẹp: nằm trong thanh trên; khi thanh trên cuộn khuất thì nổi ở góc dưới bên trái (PortalNav.css).
export function PortalMenuButton({ open, onOpen }) {
  const { t } = useTranslation();
  const slotRef = useRef(null);
  const floating = useScrolledPast(slotRef);
  return (
    <span className="portal-menu-slot" ref={slotRef}>
      <button
        type="button"
        className={`portal-menu-button${floating ? " is-floating" : ""}`}
        onClick={onOpen}
        aria-label={t("layout.openMenu")}
        aria-expanded={open}
        title={t("layout.openMenu")}
      >
        <span className="material-symbols-outlined" aria-hidden="true">menu</span>
      </button>
    </span>
  );
}
