import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import {
  buildFamilyQuarterData, buildGenderData, buildQuarterFinanceData, getQuarterFromDate, localizeQuarters,
  totalGenderCount,
} from "../model/dashboardCharts.js";
import GenderChart from "./charts/GenderChart";
import FamilyQuarterChart from "./charts/FamilyQuarterChart";
import FinanceQuarterChart from "./charts/FinanceQuarterChart";
import DashboardTasks from "./charts/DashboardTasks";

const GENDER_COLORS = {
  male: "var(--color-state-self)",
  female: "var(--color-state-path)",
  unknown: "var(--color-slate-500)",
};

const FINANCE_COLORS = {
  income: "#0f766e",
  expense: "#dc2626",
};

const FAMILY_COLOR = "#d4a62a";

const BAR_CHART_COLORS = {
  grid: "#eadfce",
  tick: "#7a684f",
  border: "1px solid #ecd9bc",
  background: "#fffaf3",
};

const getCurrentQuarterInfo = () => getQuarterFromDate(new Date());

export default function ManagerDashboardCharts({
  members = [],
  families = [],
  fundTransactions = [],
  tasks = [],
  loading = false,
}) {
  const { t, i18n } = useTranslation();
  const genderData = useMemo(() => buildGenderData(members), [members]);

  const familyQuarterData = useMemo(
    () => buildFamilyQuarterData(families, members, getCurrentQuarterInfo),
    [families, members]
  );

  const financeQuarterData = useMemo(
    () => buildQuarterFinanceData(fundTransactions.filter((tx) => tx.status === "approved")),
    [fundTransactions]
  );

  const localizedFamilyQuarterData = useMemo(
    () => localizeQuarters(familyQuarterData, t),
    [familyQuarterData, t]
  );

  const localizedFinanceQuarterData = useMemo(
    () => localizeQuarters(financeQuarterData, t),
    [financeQuarterData, t]
  );

  const totalMembersWithGender = totalGenderCount(genderData);

  if (loading) {
    return (
      <div className="dashboard-chart-area dashboard-chart-area-clean">
        <div className="section-card chart-card chart-empty">
          {t("manager.dashboard.charts.loading")}
        </div>
      </div>
    );
  }

  return (
    <div className="dashboard-chart-area dashboard-chart-area-clean">
      <GenderChart
        t={t}
        genderData={genderData}
        totalMembersWithGender={totalMembersWithGender}
        colors={GENDER_COLORS}
      />
      <FamilyQuarterChart
        t={t}
        localizedFamilyQuarterData={localizedFamilyQuarterData}
        colors={BAR_CHART_COLORS}
        familyColor={FAMILY_COLOR}
      />
      <FinanceQuarterChart
        t={t}
        i18n={i18n}
        localizedFinanceQuarterData={localizedFinanceQuarterData}
        colors={BAR_CHART_COLORS}
        financeColors={FINANCE_COLORS}
      />
      <DashboardTasks t={t} tasks={tasks} loading={loading} />
    </div>
  );
}
