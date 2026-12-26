const repo = require('./adminDashboard.repository');
const { vietnamParts } = require('../../shared/utils/vietnamDate');
const { isoFromParts } = require('../../shared/utils/isoCalendar');

/** Lấy thống kê cho Dashboard */
const monthSeriesFromRows = (rows = [], now = new Date()) => {
  const rowMap = new Map(rows.map((item) => [item.month_key, Number(item.total || 0)]));
  const current = vietnamParts(now); // tháng hiện tại theo giờ Việt Nam, không theo giờ máy chủ

  return Array.from({ length: 12 }, (_, index) => {
    const key = isoFromParts(current.year, current.month - 11 + index, 1).slice(0, 7);
    const [year, month] = key.split("-");

    return {
      month_key: key,
      label: `${month}/${year}`,
      total: rowMap.get(key) || 0,
    };
  });
};

async function dashboardStats(now = new Date()) {
  const tables = await repo.availableTables();
  const { total_accounts, total_members, total_clans, total_events, total_media } =
    await repo.totals(tables.has('media_files'));
  const { monthlyAccountRows, monthlyClanRows, top_clans_by_members } = await repo.activity(now);
  let plan_distribution = [];
  let upgrade_alerts = [];

  if (tables.has('plans') && tables.has('subscriptions')) {
    const { planRows, alertRows } = await repo.plans();
    const totalPlanClans = planRows.reduce((sum, item) => sum + Number(item.total || 0), 0) || 1;

    plan_distribution = planRows.map((item) => ({
      ...item,
      total: Number(item.total || 0),
      percent: Math.round((Number(item.total || 0) / totalPlanClans) * 100),
    }));

    upgrade_alerts = alertRows.map((item) => ({
      ...item,
      current_people: Number(item.current_people || 0),
      current_accounts: Number(item.current_accounts || 0),
      person_limit: Number(item.person_limit || 0),
      account_limit: Number(item.account_limit || 0),
      people_usage_percent: Number(item.people_usage_percent || 0),
      account_usage_percent: Number(item.account_usage_percent || 0),
      max_usage_percent: Math.max(Number(item.people_usage_percent || 0), Number(item.account_usage_percent || 0)),
    }));
  } else {
    plan_distribution = [
      {
        plan_name: "Chưa cấu hình gói",
        plan_code: "none",
        total: Number(total_clans || 0),
        percent: Number(total_clans || 0) ? 100 : 0,
      },
    ];
  }

  return {
    success: true,
    stats: {
      total_accounts: Number(total_accounts || 0),
      total_members: Number(total_members || 0),
      total_clans: Number(total_clans || 0),
      total_events: Number(total_events || 0),
      total_media: Number(total_media || 0),
    },
    plan_distribution,
    top_clans_by_members: top_clans_by_members.map((item) => ({
      ...item,
      member_count: Number(item.member_count || 0),
    })),
    upgrade_alerts,
    monthly_accounts: monthSeriesFromRows(monthlyAccountRows, now),
    monthly_clans: monthSeriesFromRows(monthlyClanRows, now),
  };
}

module.exports = { dashboardStats };
