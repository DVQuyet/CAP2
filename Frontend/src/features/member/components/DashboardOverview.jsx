import { Link } from "react-router-dom";

function buildDisplayName(profile, t) {
  return (
    profile?.display_name ||
    [profile?.surname, profile?.middle_name, profile?.first_name].filter(Boolean).join(" ").trim() ||
    t("posts.modal.detail.member")
  );
}

export function DashboardHero({ t, profile, clan }) {
  return (
    <section className="member-hero-panel">
      <div>
        <span className="member-kicker">{t("member.dashboard.kicker")}</span>
        <h1>{buildDisplayName(profile, t)}</h1>
        <p>
          {clan.clan_name
            ? t("member.dashboard.clanConnected", { name: clan.clan_name })
            : t("member.dashboard.clanNotConnected")}
        </p>
      </div>
      <div className="member-hero-actions">
        <Link to="/user/family-tree" className="member-btn member-btn-primary">
          <span className="material-symbols-outlined">account_tree</span>
          {t("member.dashboard.viewTree")}
        </Link>
        <Link to="/user/profile" className="member-btn member-btn-ghost">
          <span className="material-symbols-outlined">manage_accounts</span>
          {t("member.dashboard.updateProfile")}
        </Link>
      </div>
    </section>
  );
}

export function DashboardStats({ t, stats }) {
  return (
    <section className="member-stats-grid" aria-label={t("member.dashboard.stats.ariaLabel")}>
      {stats.map((card) => (
        <article className={`member-stat-card tone-${card.tone}`} key={card.label}>
          <span className="material-symbols-outlined">{card.icon}</span>
          <div>
            <strong>{card.value}</strong>
            <p>{card.label}</p>
          </div>
        </article>
      ))}
    </section>
  );
}
