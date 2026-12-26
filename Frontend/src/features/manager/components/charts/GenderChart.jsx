import { ResponsiveContainer, PieChart, Pie, Cell, Tooltip, Legend } from "recharts";
import { genderPercent } from "../../model/dashboardCharts.js";

export default function GenderChart({ t, genderData, totalMembersWithGender, colors }) {
  const genderLabel = (name) => t(`manager.dashboard.charts.gender.${name}`);

  return (
    <div className="section-card chart-card gender-chart-card">
      <div className="chart-title-row">
        <div>
          <h2>{t("manager.dashboard.charts.genderTitle")}</h2>
          <p>{t("manager.dashboard.charts.genderSubtitle")}</p>
        </div>
      </div>

      {genderData.length === 0 ? (
        <div className="chart-empty">{t("manager.dashboard.charts.emptyGender")}</div>
      ) : (
        <div className="gender-chart-layout">
          <ResponsiveContainer width="100%" height={280}>
            <PieChart>
              <Pie
                data={genderData}
                dataKey="value"
                nameKey="name"
                innerRadius={54}
                outerRadius={82}
                paddingAngle={5}
              >
                {genderData.map((entry) => (
                  <Cell key={entry.name} fill={colors[entry.name] || colors.unknown} />
                ))}
              </Pie>

              <Tooltip
                formatter={(value, name) => {
                  const percent = genderPercent(Number(value), totalMembersWithGender);

                  return [
                    t("manager.dashboard.charts.peoplePercent", { count: value, percent }),
                    genderLabel(name),
                  ];
                }}
              />

              <Legend formatter={(value) => genderLabel(value)} />
            </PieChart>
          </ResponsiveContainer>

          <div className="gender-summary">
            {genderData.map((item) => {
              const percent = genderPercent(item.value, totalMembersWithGender);

              return (
                <div className="gender-summary-item" key={item.name}>
                  <span style={{ backgroundColor: colors[item.name] || colors.unknown }} />

                  <div>
                    <strong>{item.value}</strong>
                    <p>{genderLabel(item.name)} - {percent}%</p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
