export default function DashboardTasks({ t, tasks, loading }) {
  const taskStatusLabel = (status) => t(`manager.dashboard.charts.taskStatus.${String(status || "unknown").toLowerCase()}`, { defaultValue: String(status || "") });

  return (
    <div className="section-card chart-card manager-task-card">
      <div className="chart-title-row">
        <div>
          <h2>{t("manager.dashboard.charts.tasksTitle")}</h2>
          <p>{t("manager.dashboard.charts.tasksSubtitle")}</p>
        </div>
      </div>

      <div className="quick-stats manager-task-list">
        {tasks.slice(0, 5).map((task) => (
          <div className="quick-stat-item" key={task.id}>
            <span>{task.title}</span>
            <strong className={`status-badge ${task.status}`}>
              {taskStatusLabel(task.status)}
            </strong>
          </div>
        ))}

        {!loading && tasks.length === 0 && (
          <div className="activity-item">{t("manager.dashboard.charts.emptyTasks")}</div>
        )}
      </div>
    </div>
  );
}
