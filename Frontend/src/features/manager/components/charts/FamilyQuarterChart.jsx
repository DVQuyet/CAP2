import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip } from "recharts";

export default function FamilyQuarterChart({ t, localizedFamilyQuarterData, colors, familyColor }) {
  return (
    <div className="section-card chart-card family-chart-card">
      <div className="chart-title-row">
        <div>
          <h2>{t("manager.dashboard.charts.familyTitle")}</h2>
          <p>{t("manager.dashboard.charts.familySubtitle")}</p>
        </div>

        <span className="chart-badge">{t("manager.dashboard.charts.threeMonths")}</span>
      </div>

      {localizedFamilyQuarterData.length === 0 ? (
        <div className="chart-empty">{t("manager.dashboard.charts.emptyFamily")}</div>
      ) : (
        <ResponsiveContainer width="100%" height={220}>
          <BarChart data={localizedFamilyQuarterData} margin={{ top: 20, right: 20, left: 0, bottom: 10 }} barCategoryGap="28%">
            <CartesianGrid strokeDasharray="4 4" vertical={false} stroke={colors.grid} />

            <XAxis dataKey="quarterLabel" axisLine={false} tickLine={false} tick={{ fill: colors.tick, fontSize: 14, fontWeight: 600 }} />

            <YAxis allowDecimals={false} axisLine={false} tickLine={false} tick={{ fill: colors.tick, fontSize: 14 }} />

            <Tooltip
              formatter={(value) => [t("manager.dashboard.charts.familyCount", { count: value }), t("manager.dashboard.charts.quantity")]}
              contentStyle={{
                borderRadius: "12px",
                border: colors.border,
                background: colors.background,
              }}
            />

            <Bar dataKey="total" name={t("manager.dashboard.charts.familyCountName")} fill={familyColor} radius={[12, 12, 0, 0]} maxBarSize={68} />
          </BarChart>
        </ResponsiveContainer>
      )}
    </div>
  );
}
