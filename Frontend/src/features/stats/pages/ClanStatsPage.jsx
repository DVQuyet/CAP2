import { useCallback, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { getAdminClans } from "../../../api/adminService";
import { readTreeEditSession } from "../../../services/treeEditSession";
import EmptyState from "../../../shared/components/EmptyState";
import ErrorState from "../../../shared/components/ErrorState";
import LoadingState from "../../../shared/components/LoadingState";
import { Select } from "../../../shared/components/ui";
import useAsyncData from "../../../shared/hooks/useAsyncData.js";
import { fetchClanStats } from "../api";
import { clanTreePath } from "../model/statsView.js";
import AgePyramid from "../components/AgePyramid";
import CompletenessCard from "../components/CompletenessCard";
import GenerationChart from "../components/GenerationChart";
import HometownChart from "../components/HometownChart";
import MonthChart from "../components/MonthChart";
import SummaryTiles from "../components/SummaryTiles";
import "./ClanStatsPage.css";

const TREE_PATHS = { member: "/user/family-tree", manager: "/manager/genealogy", admin: "/dashboard/genealogy" };
const NO_CLANS = [];
const loadClans = () => getAdminClans().then((data) => data.clans || NO_CLANS);

// Đường dẫn bổ sung hồ sơ: quản lý/admin sửa ở cây của khu quản lý; thành viên chỉ có khi đang giữ khóa sửa tạm còn hạn.
const editPath = (role, canEdit) => {
  if (canEdit) return role === "member" ? TREE_PATHS.manager : TREE_PATHS[role];
  return readTreeEditSession() ? TREE_PATHS.member : null;
};

function ClanPicker({ value, onChange }) {
  const { t } = useTranslation();
  const { data: clans } = useAsyncData(loadClans, { initialData: NO_CLANS });
  if (clans.length < 2) return null;
  return (
    <label className="cst-picker">
      <span>{t("clanStats.chooseClan")}</span>
      <Select value={value ?? ""} onChange={(event) => onChange(Number(event.target.value) || null)}>
        {clans.map((clan) => <option key={clan.id} value={clan.id}>{clan.clan_name}</option>)}
      </Select>
    </label>
  );
}

function StatsBody({ stats, treePath, listPath, clanId, busy }) {
  return (
    <div className={`cst-body${busy ? " is-busy" : ""}`} aria-busy={busy}>
      <SummaryTiles summary={stats.summary} lifespan={stats.lifespan} />
      <div className="cst-grid">
        <div className="cst-col">
          <GenerationChart generations={stats.generations} />
          <HometownChart hometowns={stats.hometowns} total={stats.summary.total} />
        </div>
        <div className="cst-col">
          <AgePyramid pyramid={stats.age_pyramid} />
          <CompletenessCard completeness={stats.completeness} treePath={treePath} listPath={listPath} clanId={clanId} />
          <MonthChart kind="birth" counts={stats.months.birth_solar} />
          <MonthChart kind="death" counts={stats.months.death_lunar} />
        </div>
      </div>
    </div>
  );
}

// Thống kê dòng họ, dùng chung cho ba vai trò. Số liệu do máy chủ gộp sẵn theo đúng những người mà người xem được thấy.
export default function ClanStatsPage({ role = "member" }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [chosenClanId, setChosenClanId] = useState(null);
  const load = useCallback(() => fetchClanStats(role === "admin" ? chosenClanId : null), [role, chosenClanId]);
  const { data: loaded, loading, error, reload } = useAsyncData(load);
  // Đổi dòng họ thì bỏ số liệu của họ trước cho tới khi có kết quả; tải lại cùng một họ thì vẫn giữ.
  const data = chosenClanId && Number(loaded?.clan?.id) !== chosenClanId ? null : loaded;

  const treePath = data ? editPath(role, data.can_edit) : null;
  const clanId = role === "admin" ? data?.clan?.id : null;
  const isEmpty = data?.stats?.summary.total === 0;
  return (
    <div className="cst-page">
      <header className="cst-head">
        <div className="page-heading-on-dark">
          <h1>{t("clanStats.title")}</h1>
          <p>{data?.clan?.name ? t("clanStats.intro", { clan: data.clan.name }) : t("clanStats.introPlain")}</p>
        </div>
        {role === "admin" ? <ClanPicker value={chosenClanId ?? data?.clan?.id} onChange={setChosenClanId} /> : null}
      </header>
      {loading && !data ? <LoadingState variant="cards" count={6} className="cst-loading" /> : null}
      {error ? <ErrorState error={error} onRetry={reload} /> : null}
      {data && !error && isEmpty ? (
        <EmptyState
          icon="monitoring"
          title={t("clanStats.emptyTitle")}
          hint={t("clanStats.emptyHint")}
          actionLabel={treePath ? t("clanStats.openTree") : undefined}
          onAction={treePath ? () => navigate(clanTreePath(treePath, clanId)) : undefined}
        />
      ) : null}
      {data && !error && !isEmpty ? (
        <StatsBody stats={data.stats} treePath={treePath} listPath={treePath || TREE_PATHS[role]} clanId={clanId} busy={loading} />
      ) : null}
    </div>
  );
}
