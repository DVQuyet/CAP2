// Dùng chung với features/tree/api.js (API cây gia phả tách khỏi file này ở E7.3).
export {
  request as managerRequest,
  requestWithHistoricalConfirmation as managerRequestWithConfirmation,
  BASE_URL as MANAGER_BASE_URL,
} from "./manager/request.js";

export {
  getMembers,
  createMember,
  getMemberRelations,
  updateMemberRelations,
  getMemberDetail,
  updateMemberByManager,
} from "./manager/accounts.js";

export {
  getManagerTree,
  getManagerClanInfo,
  updateManagerClanInfo,
  describeKinshipAPI,
  updatePersonPositionAPI,
  createFamilyAPI,
  addFamilyChildAPI,
  getDuplicateCandidates,
  dismissDuplicatePair,
} from "./manager/clan.js";

export {
  getFundOverviewAPI,
  getFundStatsAPI,
  getFundTransactionsAPI,
  addFundIncomeAPI,
  addFundExpenseAPI,
} from "./manager/fund.js";

export {
  getPendingUsers,
  approveUserAPI,
  rejectUserAPI,
  getPendingPosts,
  approvePostAPI,
  rejectPostAPI,
  getPendingProfileUpdates,
  approveProfileUpdateAPI,
  rejectProfileUpdateAPI,
  getPendingMemories,
  approveMemoryAPI,
  rejectMemoryAPI,
  getPendingReviewData,
  refreshPendingApprovalsAPI,
} from "./manager/approvals.js";

export {
  assignTaskAPI,
  bulkAssignTasksAPI,
  getTasksAPI,
  completeTaskAPI,
  updateAssignedTaskAPI,
  deleteAssignedTaskAPI,
} from "./manager/tasks.js";

export {
  getManagerEventsAPI,
  createManagerEventAPI,
  createEventTaskAPI,
  updateManagerEventAPI,
  deleteManagerEventAPI,
} from "./manager/events.js";

export { getStats, getDashboardData } from "./manager/dashboard.js";

export { getMediaAPI, getMediaLibraryData } from "./manager/media.js";
