import i18n from "../../i18n/i18n";
import { getPendingReviewData } from "./approvals.js";
import { getTasksAPI } from "./tasks.js";
import { asArray, request } from "./request.js";

export const getStats = () => request("/stats", {}, i18n.t("apiErrors.manager.loadStats"));

export const getDashboardData = async () => {
  const [stats, pending, tasks] = await Promise.all([
    getStats(),
    getPendingReviewData(),
    getTasksAPI().catch(() => []),
  ]);

  return {
    stats: stats || {},
    ...pending,
    tasks: asArray(tasks),
  };
};
