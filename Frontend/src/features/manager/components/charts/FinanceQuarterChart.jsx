import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend } from "recharts";
import { formatMoney, formatShortMoney } from "../../model/dashboardCharts.js";

export default function FinanceQuarterChart({ t, i18n, localizedFinanceQuarterData, colors, financeColors }) {
  return (
    <div className="section-card chart-card finance-quarter-card">
      <div className="chart-title-row">
        <div>
          <h2>{t("manager.dashboard.charts.financeTitle")}</h2>
          <p>{t("manager.dashboard.charts.financeSubtitle")}</p>
        </div>
      </div>

      {localizedFinanceQuarterData.length === 0 ? (
        <div className="chart-empty">{t("manager.dashboard.charts.emptyFinance")}</div>
      ) : (
        <ResponsiveContainer width="100%" height={215}>
          <BarChart data={localizedFinanceQuarterData} margin={{ top: 20, right: 24, left: 10, bottom: 10 }} barGap={10} barCategoryGap="30%">
            <CartesianGrid strokeDasharray="4 4" vertical={false} stroke={colors.grid} />

            <XAxis dataKey="quarterLabel" axisLine={false} tickLine={false} tick={{ fill: colors.tick, fontSize: 14, fontWeight: 600 }} />

            <YAxis axisLine={false} tickLine={false} tick={{ fill: colors.tick, fontSize: 14 }} tickFormatter={(value) => formatShortMoney(value, t)} />

            <Tooltip
              formatter={(value, name) => [formatMoney(value, i18n.language), name]}
              contentStyle={{
                borderRadius: "12px",
                border: colors.border,
                background: colors.background,
              }}
            />

            <Legend wrapperStyle={{ paddingTop: 14, fontWeight: 700 }} iconType="circle" />

            <Bar dataKey="income" name={t("manager.dashboard.charts.income")} fill={financeColors.income} radius={[10, 10, 0, 0]} maxBarSize={54} />

            <Bar dataKey="expense" name={t("manager.dashboard.charts.expense")} fill={financeColors.expense} radius={[10, 10, 0, 0]} maxBarSize={54} />
          </BarChart>
        </ResponsiveContainer>
      )}
    </div>
  );
}
